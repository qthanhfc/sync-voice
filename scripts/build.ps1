param(
    [ValidatePattern('^v[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$')]
    [string]$Version = 'v0.8.1',
    [ValidateSet('windows-x64', 'macos-x64', 'macos-arm64', 'linux-x64', 'linux-arm64')]
    [string]$Target = 'windows-x64',
    [string]$Go = 'go'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$platforms = @{
    'windows-x64' = @('windows', 'amd64', 'SyncVoice.exe')
    'macos-x64'   = @('darwin', 'amd64', 'syncvoice')
    'macos-arm64' = @('darwin', 'arm64', 'syncvoice')
    'linux-x64'   = @('linux', 'amd64', 'syncvoice')
    'linux-arm64' = @('linux', 'arm64', 'syncvoice')
}
$goOS, $goArch, $fileName = $platforms[$Target]
$buildEnvironment = @{
    GOOS = $goOS
    GOARCH = $goArch
    GOAMD64 = 'v1'
    GOARM64 = 'v8.0'
    CGO_ENABLED = '0'
}
$previousEnvironment = @{}
foreach ($key in $buildEnvironment.Keys) {
    $previousEnvironment[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
}

Push-Location (Join-Path $PSScriptRoot '..')
try {
    $hostOS, $hostArch = & $Go env GOHOSTOS GOHOSTARCH
    if ($goOS -eq 'windows' -and "$hostOS/$hostArch" -ne 'windows/amd64') {
        throw 'Generate the Windows release on Windows with an x64 Go toolchain.'
    }
    foreach ($key in $buildEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($key, $buildEnvironment[$key], 'Process')
    }

    $buildDir = "dist/$Version"
    if ($goOS -eq 'windows') {
        & $Go generate ./cmd/syncvoice
        $linkFlags = '-H=windowsgui -s -w'
    } else {
        $buildDir = "$buildDir/$Target"
        $linkFlags = '-s -w'
    }
    New-Item -ItemType Directory -Path $buildDir -Force | Out-Null
    $executable = "$buildDir/$fileName"
    $package = $executable
    if ($goOS -eq 'darwin') {
        $package = "$buildDir/SyncVoice.app"
        $executable = "$package/Contents/MacOS/$fileName"
        New-Item -ItemType Directory -Path "$package/Contents/MacOS" -Force | Out-Null
        $bundleVersion = $Version.Substring(1).Split('-')[0]
        (Get-Content -LiteralPath 'scripts/macos/Info.plist' -Raw).Replace('@VERSION@', $bundleVersion) |
            Set-Content -LiteralPath "$package/Contents/Info.plist" -Encoding utf8
    }
    & $Go build -trimpath -buildvcs=false -ldflags $linkFlags -o $executable ./cmd/syncvoice

    $notices = "$buildDir/THIRD-PARTY-NOTICES.txt"
    $goRoot = & $Go env GOROOT
    # Include licenses from modules used only on other targets, even on a fresh checkout.
    & $Go mod download all
    $modules = & $Go list -m -f '{{if not .Main}}{{.Path}}|{{.Dir}}{{end}}' all
    $sources = @("Go toolchain|$goRoot") + @($modules | Where-Object { $_ })
    $content = foreach ($source in $sources) {
        $name, $directory = $source -split '\|', 2
        $licenseFiles = Get-ChildItem -LiteralPath $directory -File |
            Where-Object { $_.Name -match '^(LICENSE|COPYING|NOTICE|PATENTS)(\.|$)' }
        if (-not $licenseFiles) { throw "No license found for $name" }
        foreach ($file in $licenseFiles) {
            "=== $name / $($file.Name) ==="
            Get-Content -LiteralPath $file.FullName -Raw
            ''
        }
    }
    $vendor = Join-Path $goRoot 'src/vendor'
    $vendorNotices = if (Test-Path -LiteralPath $vendor) {
        foreach ($file in Get-ChildItem -LiteralPath $vendor -File -Recurse |
                Where-Object { $_.Name -in 'LICENSE', 'PATENTS' }) {
            $relative = [IO.Path]::GetRelativePath($goRoot, $file.FullName)
            "=== Go toolchain / $relative ==="
            Get-Content -LiteralPath $file.FullName -Raw
            ''
        }
    }
    ($content + $vendorNotices) | Set-Content -LiteralPath $notices -Encoding utf8

    $archive = "dist/SyncVoice-$Version-$Target.zip"
    $files = @($package, $notices, 'LICENSE', 'README.md', 'docs')
    if ($goOS -eq 'darwin') {
        $env:GOOS = $hostOS
        $env:GOARCH = $hostArch
        & $Go run ./scripts/package-macos.go $archive @files
    } else {
        Compress-Archive -LiteralPath $files -DestinationPath $archive -Force
    }
    $hash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  $(Split-Path -Leaf $archive)" | Set-Content -LiteralPath "$archive.sha256" -Encoding ascii
    Get-Item -LiteralPath $executable, $archive, "$archive.sha256" |
        Select-Object FullName, Length
} finally {
    foreach ($key in $previousEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($key, $previousEnvironment[$key], 'Process')
    }
    Pop-Location
}

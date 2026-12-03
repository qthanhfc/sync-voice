$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$script:record = $null
$startEndpoint = [System.Windows.Automation.Text.TextPatternRangeEndpoint]::Start
$endEndpoint = [System.Windows.Automation.Text.TextPatternRangeEndpoint]::End

function Get-RangeText($range, [int]$limit) {
    # Some Chromium providers stall on GetText for a degenerate caret range.
    # Compare endpoints first; an empty range has no text to request remotely.
    if ($range.CompareEndpoints($startEndpoint, $range, $endEndpoint) -eq 0) { return '' }
    return $range.GetText($limit)
}

function Read-FocusedText {
    $element = [System.Windows.Automation.AutomationElement]::FocusedElement
    if ($null -eq $element -or $element.Current.IsPassword -or -not $element.Current.IsEnabled -or
        $element.Current.ControlType -ne [System.Windows.Automation.ControlType]::Edit) { return $null }
    $pattern = $null
    if (-not $element.TryGetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern, [ref]$pattern)) { return $null }
    if ($pattern.SupportedTextSelection -eq [System.Windows.Automation.SupportedTextSelection]::None) { return $null }
    $document = $pattern.DocumentRange
    if ($document.GetAttributeValue([System.Windows.Automation.TextPattern]::IsReadOnlyAttribute) -eq $true) { return $null }
    $full = [string](Get-RangeText $document 65537)
    if ($full.Length -gt 65536) { return $null }
    $selections = @($pattern.GetSelection())
    if ($selections.Count -ne 1) { return $null }
    $selection = $selections[0]
    $selected = [string](Get-RangeText $selection 2001)
    if ($selected.Length -gt 2000 -or [regex]::IsMatch($selected, '[\p{Cc}\u2028\u2029]')) { return $null }
    $prefixRange = $document.Clone()
    $prefixRange.MoveEndpointByRange($endEndpoint, $selection, $startEndpoint)
    $suffixRange = $document.Clone()
    $suffixRange.MoveEndpointByRange($startEndpoint, $selection, $endEndpoint)
    $prefix = [string](Get-RangeText $prefixRange 65537)
    $suffix = [string](Get-RangeText $suffixRange 65537)
    if ($full -cne ($prefix + $selected + $suffix)) { return $null }
    return [pscustomobject]@{
        identity = ($element.GetRuntimeId() -join ','); element = $element; pattern = $pattern
        document = $document; selection = $selection; full = $full
        prefix = $prefix; selected = $selected; suffix = $suffix
    }
}

function Find-InsertedRange($snapshot, [string]$value, [string]$prefix, [string]$suffix) {
    if ($snapshot.selected -cne '' -or $snapshot.prefix -cne ($prefix + $value)) { return $null }
    $search = $snapshot.document.Clone()
    $search.MoveEndpointByRange($endEndpoint, $snapshot.selection, $startEndpoint)
    $found = $search.FindText($value, $true, $false)
    if ($null -eq $found -or (Get-RangeText $found 2001) -cne $value) { return $null }
    $before = $snapshot.document.Clone()
    $before.MoveEndpointByRange($endEndpoint, $found, $startEndpoint)
    $after = $snapshot.document.Clone()
    $after.MoveEndpointByRange($startEndpoint, $found, $endEndpoint)
    if ((Get-RangeText $before 65537) -cne $prefix -or (Get-RangeText $after 65537) -cne $suffix) { return $null }
    return $found
}

function Read-ExpectedText([string]$identity, [string]$expected) {
    for ($attempt = 0; $attempt -lt 25; $attempt++) {
        $snapshot = Read-FocusedText
        if ($null -eq $snapshot -or $snapshot.identity -cne $identity) { return $null }
        if ($snapshot.full -ceq $expected) { return $snapshot }
        Start-Sleep -Milliseconds 10
    }
    return $null
}

function Invoke-Editor($request) {
    if ($request.command -eq 'ping') { return @{status='ready'} }
    if ($request.command -eq 'capture') {
        $script:record = $null
        $before = Read-FocusedText
        if ($null -eq $before) { return @{status='unsupported'} }
        $script:record = [pscustomobject]@{
            id = [guid]::NewGuid().ToString('N'); before = $before; after = ''
            inserted = ''; range = $null
        }
        return @{status='captured'; id=$script:record.id}
    }
    if ($null -eq $script:record -or $request.id -cne $script:record.id) { return @{status='changed'} }
    $record = $script:record
    $current = Read-FocusedText
    if ($null -eq $current -or $current.identity -cne $record.before.identity) { return @{status='no_focus'} }
    if ($request.command -eq 'commit') {
        $expected = $record.before.prefix + [string]$request.text + $record.before.suffix
        if ($current.full -cne $expected) { $current = Read-ExpectedText $record.before.identity $expected }
        if ($null -eq $current) { return @{status='changed'} }
        $range = Find-InsertedRange $current ([string]$request.text) $record.before.prefix $record.before.suffix
        if ($null -eq $range) { return @{status='unsupported'} }
        $record.after = $expected
        $record.inserted = [string]$request.text
        $record.range = $range
        return @{status='tracked'; id=$record.id}
    }
    if ($request.command -eq 'select') {
        if ($null -eq $record.range -or $current.full -cne $record.after -or (Get-RangeText $record.range 2001) -cne $record.inserted) {
            return @{status='changed'}
        }
        $before = $current.document.Clone()
        $before.MoveEndpointByRange($endEndpoint, $record.range, $startEndpoint)
        $after = $current.document.Clone()
        $after.MoveEndpointByRange($startEndpoint, $record.range, $endEndpoint)
        if ((Get-RangeText $before 65537) -cne $record.before.prefix -or (Get-RangeText $after 65537) -cne $record.before.suffix) {
            return @{status='changed'}
        }
        $record.range.Select()
        $check = Read-FocusedText
        if ($null -eq $check -or $check.identity -cne $current.identity) { return @{status='no_focus'} }
        if ($check.full -cne $record.after -or $check.selected -cne $record.inserted -or
            $check.prefix -cne $record.before.prefix -or $check.suffix -cne $record.before.suffix) {
            return @{status='changed'}
        }
        return @{status='selected'; text=$record.before.selected}
    }
    if ($request.command -eq 'finish') {
        $value = [string]$request.text
        $expected = $record.before.prefix + $value + $record.before.suffix
        if ($current.full -cne $expected) { $current = Read-ExpectedText $record.before.identity $expected }
        if ($null -eq $current) {
            $script:record = $null
            return @{status='uncertain'}
        }
        if ($request.undo -eq $true) {
            $script:record = $null
            return @{status='applied'}
        }
        $range = Find-InsertedRange $current $value $record.before.prefix $record.before.suffix
        if ($null -eq $range) {
            $script:record = $null
            return @{status='uncertain'}
        }
        $record.after = $expected
        $record.inserted = $value
        $record.range = $range
        return @{status='applied'}
    }
    return @{status='unsupported'}
}

[Console]::WriteLine('{"status":"ready"}')
while ($null -ne ($line = [Console]::ReadLine())) {
    try {
        if ($line.Length -gt 32768) { throw 'Request too large' }
        $reply = Invoke-Editor ($line | ConvertFrom-Json)
    } catch {
        $script:record = $null
        $reply = @{status='unsupported'}
    }
    [Console]::WriteLine(($reply | ConvertTo-Json -Compress))
}

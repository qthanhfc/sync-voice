package receiver

import (
	"archive/zip"
	"bytes"
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

var testDocumentPDF = []byte("%PDF-1.7\n% Test document\n%%EOF\n")

func officeDocument(t *testing.T, extension, part string) []byte {
	t.Helper()
	var data bytes.Buffer
	pkg := zip.NewWriter(&data)
	manifest, err := pkg.Create("[Content_Types].xml")
	if err != nil {
		t.Fatal(err)
	}
	_, err = fmt.Fprintf(manifest, `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/%s" ContentType="%s"/></Types>`,
		part, officeDocumentTypes[extension])
	if err != nil {
		t.Fatal(err)
	}
	main, err := pkg.Create(part)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := main.Write([]byte("<main/>")); err != nil {
		t.Fatal(err)
	}
	if err := pkg.Close(); err != nil {
		t.Fatal(err)
	}
	return data.Bytes()
}

func TestDocumentFolderKeepsOriginalBytesAndIndependentReceipts(t *testing.T) {
	settings := imageTestSettings(t)
	server := newServer(testAddress, "PC", nil, nil)
	server.options.Images.Folder = settings.Folder
	server.options.Documents.Folder = settings.Folder
	paired := pairRequest(server, qrCode(t, server), phoneToken)
	assertStatus(t, paired, http.StatusOK)
	capabilities := decodeJSON[struct {
		Documents fileCapabilities `json:"documents"`
	}](t, paired).Documents
	if capabilities.Chat || capabilities.MaxBytes != 50<<20 || capabilities.Next != 1 || capabilities.FolderRevision != 1 {
		t.Fatalf("document capabilities: %+v", capabilities)
	}

	const route = "/api/documents/1?target=folder&folderRevision=1"
	name := "Báo cáo tháng 12.pdf"
	assertStatus(t, upload(t, server, route, "", name, testDocumentPDF), http.StatusUnauthorized)
	got := requireImageResult(t, upload(t, server, route, phoneToken, name, testDocumentPDF), http.StatusOK, ImageSaved)
	if got.Filename != name || got.Next != 2 {
		t.Fatalf("document receipt: %+v", got)
	}
	if replay := requireImageResult(t, request(server, "GET", "/api/documents/1", phoneToken, ""), http.StatusOK, ImageSaved); replay != got {
		t.Fatalf("receipt changed: %+v, want %+v", replay, got)
	}
	requireImageResult(t, upload(t, server, route, phoneToken, name, testDocumentPDF), http.StatusOK, ImageSaved)
	requireImageResult(t, upload(t, server, route, phoneToken, name, []byte("%PDF-2.0\n%%EOF\n")), http.StatusConflict, imageConflict)
	requireImageResult(t, upload(t, server, "/api/images/1?target=folder&folderRevision=1", phoneToken, "photo.png", testPNG(t, 40)),
		http.StatusOK, ImageSaved)

	other := requireImageResult(t, upload(t, server, "/api/documents/2?target=folder&folderRevision=1", phoneToken, name, testDocumentPDF),
		http.StatusOK, ImageSaved)
	if other.Filename != "Báo cáo tháng 12 (2).pdf" {
		t.Fatalf("duplicate filename: %+v", other)
	}
	for _, filename := range []string{got.Filename, other.Filename} {
		data, err := os.ReadFile(filepath.Join(settings.Folder().Path, filename))
		if err != nil || !bytes.Equal(data, testDocumentPDF) {
			t.Fatalf("file %q changed or missing: %v", filename, err)
		}
	}
	entries, err := os.ReadDir(settings.Folder().Path)
	if err != nil || len(entries) != 3 {
		t.Fatalf("unexpected files: %v, %v", entries, err)
	}
}

func TestDocumentChatKeepsALocalFileAndPastesAtMostOnce(t *testing.T) {
	settings := imageTestSettings(t)
	server := newServer(testAddress, "PC", nil, nil)
	data := officeDocument(t, ".docx", "word/document.xml")
	var captured, pasted int
	var files []string
	server.options.Documents = DocumentOptions{
		Folder: settings.Folder,
		CapturePaste: func(context.Context) PasteDocument {
			captured++
			return func(_ context.Context, path string) FileResult {
				pasted++
				if got, err := os.ReadFile(path); err != nil || !bytes.Equal(got, data) {
					t.Fatalf("paste ran before the original file was published: %v", err)
				}
				if pasted == 2 {
					return ImageClipboardChanged
				}
				return ImagePasteRequested
			}
		},
		Received: func(path string) { files = append(files, path) },
	}
	assertStatus(t, pairRequest(server, qrCode(t, server), phoneToken), http.StatusOK)
	const name = "Biên bản.docx"
	const route = "/api/documents/1?target=chat&folderRevision=1"
	requireImageResult(t, upload(t, server, route, phoneToken, name, data), http.StatusOK, ImagePasteRequested)
	requireImageResult(t, upload(t, server, route, phoneToken, name, data), http.StatusOK, ImagePasteRequested)
	requireImageResult(t, request(server, "GET", "/api/documents/1", phoneToken, ""), http.StatusOK, ImagePasteRequested)
	if captured != 1 || pasted != 1 || len(files) != 1 || files[0] != filepath.Join(settings.Folder().Path, name) {
		t.Fatalf("capture=%d, paste=%d, received=%v", captured, pasted, files)
	}
	fallback := requireImageResult(t, upload(t, server, "/api/documents/2?target=chat&folderRevision=1", phoneToken, name, data),
		http.StatusOK, documentReady)
	if fallback.Filename != "Biên bản (2).docx" || len(files) != 2 || filepath.Base(files[1]) != fallback.Filename {
		t.Fatalf("manual attachment missing: %+v, %v", fallback, files)
	}
}

func TestDocumentRejectsWrongContentAndOutdatedFolder(t *testing.T) {
	settings := imageTestSettings(t)
	server := newServer(testAddress, "PC", nil, nil)
	server.options.Documents.Folder = settings.Folder
	assertStatus(t, pairRequest(server, qrCode(t, server), phoneToken), http.StatusOK)
	tests := []struct {
		name   string
		data   []byte
		result FileResult
	}{
		{"exe.bin", []byte("text"), documentUnsupported},
		{"fake.pdf", []byte("plain text"), documentInvalid},
		{"broken.pdf", []byte("%PDF-1.7\nmissing trailer"), documentInvalid},
		{"wrong.docx", officeDocument(t, ".xlsx", "xl/workbook.xml"), documentInvalid},
		{"empty.txt", nil, documentInvalid},
		{"binary.csv", testPNG(t, 50), documentInvalid},
		{"hợp lệ.xlsx", officeDocument(t, ".xlsx", "xl/workbook.xml"), ImageSaved},
		{"hợp lệ.pptx", officeDocument(t, ".pptx", "ppt/presentation.xml"), ImageSaved},
		{"danh sách.csv", []byte("Tên,Số\nBình,1\n"), ImageSaved},
		{"ghi chú.txt", []byte("Ghi chú"), ImageSaved},
		{"hướng dẫn.md", []byte("# Hướng dẫn"), ImageSaved},
	}
	for index, sample := range tests {
		route := fmt.Sprintf("/api/documents/%d?target=folder&folderRevision=1", index+1)
		requireImageResult(t, upload(t, server, route, phoneToken, sample.name, sample.data), http.StatusOK, sample.result)
	}
	if err := settings.Select(t.TempDir()); err != nil {
		t.Fatal(err)
	}
	route := fmt.Sprintf("/api/documents/%d?target=folder&folderRevision=1", len(tests)+1)
	requireImageResult(t, upload(t, server, route, phoneToken, "file.pdf", testDocumentPDF), http.StatusOK, imageFolderChanged)

	body, contentType := imageForm(t, "large.pdf", testDocumentPDF)
	req, err := http.NewRequest("POST", "http://"+testAddress+strings.ReplaceAll(route, "Revision=1", "Revision=2"), body)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer "+phoneToken)
	req.Header.Set("Content-Type", contentType)
	req.ContentLength = maxDocumentBytes + multipartOverhead + 1
	recorder := httptest.NewRecorder()
	server.ServeHTTP(recorder, req)
	requireImageResult(t, recorder, http.StatusRequestEntityTooLarge, documentTooLarge)
}

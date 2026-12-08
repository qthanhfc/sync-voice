package receiver

import (
	"bytes"
	"context"
	"net/http"
	"os"
	"path/filepath"
	"testing"
)

func TestFilePickerReceivesOriginalImageAndDocumentOnce(t *testing.T) {
	settings := imageTestSettings(t)
	server := newServer(testAddress, "PC", nil, nil)
	server.options.Images.Folder = settings.Folder
	server.options.Documents.Folder = settings.Folder
	imageBytes := testPNG(t, 87)
	var captures, fills int
	var received []string
	server.options.FilePicker = FilePickerOptions{
		Capture: func(context.Context) FillFilePicker {
			captures++
			if captures == 2 {
				return nil
			}
			return func(_ context.Context, path string) bool {
				fills++
				data, err := os.ReadFile(path)
				if err != nil || !bytes.Equal(data, imageBytes) {
					t.Fatalf("picker received an incomplete or changed file: %v", err)
				}
				return true
			}
		},
		Received: func(path string) { received = append(received, path) },
	}
	paired := pairRequest(server, qrCode(t, server), phoneToken)
	assertStatus(t, paired, http.StatusOK)
	capabilities := decodeJSON[struct {
		Images    fileCapabilities `json:"images"`
		Documents fileCapabilities `json:"documents"`
	}](t, paired)
	if !capabilities.Images.Picker || !capabilities.Documents.Picker {
		t.Fatalf("missing picker capabilities: %+v", capabilities)
	}

	const imageRoute = "/api/images/1?target=picker&folderRevision=1"
	const documentRoute = "/api/documents/1?target=picker&folderRevision=1"
	assertStatus(t, upload(t, server, imageRoute, "", "ảnh mới.png", imageBytes), http.StatusUnauthorized)
	got := requireImageResult(t, upload(t, server, imageRoute, phoneToken, "ảnh mới.png", imageBytes), http.StatusOK, filePickerFilled)
	if replay := requireImageResult(t, upload(t, server, imageRoute, phoneToken, "ảnh mới.png", imageBytes), http.StatusOK, filePickerFilled); replay != got {
		t.Fatalf("picker receipt changed: %+v, want %+v", replay, got)
	}
	doc := requireImageResult(t, upload(t, server, documentRoute, phoneToken, "Báo cáo.pdf", testDocumentPDF), http.StatusOK, filePickerReady)
	data, err := os.ReadFile(filepath.Join(settings.Folder().Path, doc.Filename))
	if err != nil || !bytes.Equal(data, testDocumentPDF) {
		t.Fatalf("fallback lost the document: %v", err)
	}
	if captures != 2 || fills != 1 || len(received) != 2 || filepath.Base(received[0]) != got.Filename || filepath.Base(received[1]) != doc.Filename {
		t.Fatalf("capture=%d, fill=%d, received=%v", captures, fills, received)
	}
	requireImageResult(t, request(server, "GET", "/api/documents/1", phoneToken, ""), http.StatusOK, filePickerReady)
}

func TestFilePickerRejectsOldFolderAndInvalidImageBeforeFilling(t *testing.T) {
	settings := imageTestSettings(t)
	server := newServer(testAddress, "PC", nil, nil)
	server.options.Images.Folder = settings.Folder
	server.options.FilePicker = FilePickerOptions{
		Capture: func(context.Context) FillFilePicker {
			return func(context.Context, string) bool { t.Fatal("invalid file reached the picker"); return false }
		},
		Received: func(string) { t.Fatal("a rejected file was published") },
	}
	assertStatus(t, pairRequest(server, qrCode(t, server), phoneToken), http.StatusOK)
	if err := settings.Select(t.TempDir()); err != nil {
		t.Fatal(err)
	}
	requireImageResult(t, upload(t, server, "/api/images/1?target=picker&folderRevision=1", phoneToken, "photo.png", testPNG(t, 20)),
		http.StatusOK, imageFolderChanged)
	requireImageResult(t, upload(t, server, "/api/images/1?target=picker&folderRevision=2", phoneToken, "photo.png", []byte("wrong")),
		http.StatusOK, imageUnsupported)
}

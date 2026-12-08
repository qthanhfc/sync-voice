package receiver

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
)

func TestMediaUsesPairedSessionsAndReplaysCompletedActions(t *testing.T) {
	server := newServer(testAddress, "PC", nil, nil)
	appID, otherID := strings.Repeat("a", 32), strings.Repeat("b", 32)
	phone, second := strings.Repeat("a", 32), strings.Repeat("b", 32)
	launches := 0
	audio := MediaAudioState{Volume: 48}
	server.options.Media = MediaOptions{
		Playback: func(action MediaAction) bool { return action == MediaNext },
		Audio: func(action MediaAction) (MediaAudioState, bool) {
			switch action {
			case MediaVolumeUp:
				audio.Volume += 2
			case MediaMute:
				audio.Muted = true
			case MediaUnmute:
				audio.Muted = false
			}
			return audio, true
		},
		Apps: func() []MediaApp { return []MediaApp{{ID: appID, Name: "Máy tính"}} },
		Icon: func(id string) []byte {
			if id == appID {
				return []byte("sample icon")
			}
			return nil
		},
		Launch: func(id string) MediaLaunchResult {
			if id != appID {
				return MediaAppUnavailable
			}
			launches++
			return MediaLaunchRequested
		},
	}
	post := func(token string, cmd mediaCommand, code int, result string) mediaResponse {
		t.Helper()
		body, err := json.Marshal(cmd)
		if err != nil {
			t.Fatal(err)
		}
		reply := request(server, http.MethodPost, "/api/media/actions", token, string(body))
		var receipt mediaResponse
		if reply.Code != code || json.Unmarshal(reply.Body.Bytes(), &receipt) != nil || receipt.Result != result {
			t.Fatalf("media request got %d %s, want %d %s", reply.Code, reply.Body, code, result)
		}
		return receipt
	}
	launch := mediaCommand{Sequence: 1, Action: MediaLaunchApp, AppID: appID}
	post("", launch, http.StatusUnauthorized, "")
	for _, token := range []string{phone, second} {
		result := pairRequest(server, qrCode(t, server), token)
		if result.Code != http.StatusOK || !strings.Contains(result.Body.String(), `"media":true`) {
			t.Fatalf("media not advertised to paired phone: %d %s", result.Code, result.Body)
		}
	}
	initial := request(server, http.MethodGet, "/api/media", phone, "")
	if initial.Code != http.StatusOK || !strings.Contains(initial.Body.String(), `"volume":48,"muted":false`) || !strings.Contains(initial.Body.String(), `"name":"Máy tính"`) {
		t.Fatalf("initial media info: %d %s", initial.Code, initial.Body)
	}
	post(phone, mediaCommand{Sequence: 1, Action: MediaLaunchApp, AppID: `C:\unselected.exe`}, http.StatusBadRequest, "")
	post(phone, launch, http.StatusOK, string(MediaLaunchRequested))
	post(phone, launch, http.StatusOK, string(MediaLaunchRequested))
	post(phone, mediaCommand{Sequence: 1, Action: MediaLaunchApp, AppID: otherID}, http.StatusConflict, "conflict")
	checked := request(server, http.MethodGet, "/api/media/actions/1", phone, "")
	if checked.Code != http.StatusOK || !strings.Contains(checked.Body.String(), string(MediaLaunchRequested)) || launches != 1 {
		t.Fatalf("media check: %d %s, launches %d", checked.Code, checked.Body, launches)
	}
	post(second, launch, http.StatusOK, string(MediaLaunchRequested))
	post(phone, mediaCommand{Sequence: 2, Action: MediaLaunchApp, AppID: otherID}, http.StatusOK, string(MediaAppUnavailable))
	receipt := post(phone, mediaCommand{Sequence: 3, Action: MediaVolumeUp}, http.StatusOK, "volume_changed")
	if receipt.MediaAudioState == nil || receipt.Volume != 50 || launches != 2 {
		t.Fatalf("audio %+v or launches %d", receipt.MediaAudioState, launches)
	}
	muted := post(phone, mediaCommand{Sequence: 4, Action: MediaMute}, http.StatusOK, "mute_changed")
	unmuted := post(phone, mediaCommand{Sequence: 5, Action: MediaUnmute}, http.StatusOK, "mute_changed")
	if muted.MediaAudioState == nil || unmuted.MediaAudioState == nil || !muted.Muted || unmuted.Muted || muted.Volume != 50 || unmuted.Volume != 50 {
		t.Fatalf("mute changed volume or returned the wrong state: %+v / %+v", muted.MediaAudioState, unmuted.MediaAudioState)
	}
	post(phone, mediaCommand{Sequence: 6, Action: MediaNext}, http.StatusOK, "requested")
	iconPath := "/api/media/apps/" + appID + "/icon"
	if icon := request(server, http.MethodGet, iconPath, phone, ""); icon.Code != 200 || icon.Header().Get("Content-Type") != "image/png" {
		t.Fatalf("unexpected icon response: %d %s", icon.Code, icon.Body)
	}
	server.Disconnect(server.Devices()[0].ID)
	if icon := request(server, http.MethodGet, iconPath, phone, ""); icon.Code != http.StatusUnauthorized {
		t.Fatalf("disconnected phone received icon: %d", icon.Code)
	}
}

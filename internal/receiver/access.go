package receiver

import (
	"cmp"
	"slices"
	"time"
)

// Access limits what the receiver accepts from a paired phone.
type Access uint8

const (
	ReceiveFiles Access = 1 << iota
	SendFiles
	UseInput
	UsePointer
	UseMedia
	OpenApps
	FullAccess    = ReceiveFiles | SendFiles | UseInput | UsePointer | UseMedia | OpenApps
	DefaultAccess = FullAccess
)

const SessionLifetime = 8 * time.Hour
const presenceLifetime = 35 * time.Second

func (a Access) Has(required Access) bool { return a&required == required }

func (s *Server) sessionLocked(token string) *phoneSession {
	phone := s.sessions[token]
	if phone != nil && !time.Now().Before(phone.expires) {
		s.revokeLocked(token, phone)
		return nil
	}
	return phone
}

func (s *Server) revokeLocked(token string, phone *phoneSession) {
	phone.disconnected = true
	phone.expiryTimer.Stop()
	s.releaseTrackpad(phone)
	phone.stopFileUploads()
	s.clearPhoneParts(phone)
	if s.recent != nil && s.recent.state == &phone.sendState {
		s.recent = nil
	}
	if phone.share != nil {
		delete(s.shares, phone.share.token)
	}
	delete(s.sessions, token)
	s.removePhoneInbox(phone)
}

func (s *Server) DeviceAccess(id uint64) (Access, time.Time, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for token, phone := range s.sessions {
		if phone.device.ID == id && s.sessionLocked(token) != nil {
			return phone.access, phone.expires, true
		}
	}
	return 0, time.Time{}, false
}

func (s *Server) SetDeviceAccess(id uint64, rights Access) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for token, phone := range s.sessions {
		if phone.device.ID != id || s.sessionLocked(token) == nil {
			continue
		}
		previous := phone.access
		phone.access = rights & FullAccess
		if previous.Has(ReceiveFiles) && !rights.Has(ReceiveFiles) {
			s.removePhoneInbox(phone)
		}
		if !rights.Has(UsePointer) {
			s.releaseTrackpad(phone)
		}
		if previous&^rights&(UseInput|SendFiles) != 0 {
			phone.stopFileUploads()
			s.clearPhoneParts(phone)
		}
		if !rights.Has(UseInput) {
			if phone.share != nil {
				delete(s.shares, phone.share.token)
				phone.share = nil
			}
			if s.recent != nil && s.recent.state == &phone.sendState {
				s.recent = nil
			}
			phone.pending = nil
		}
		return nil
	}
	return ErrDeviceNotFound
}

func (s *Server) OnlineRecipients() []Device {
	s.mu.Lock()
	defer s.mu.Unlock()
	var devices []Device
	now := time.Now()
	for token, phone := range s.sessions {
		if s.sessionLocked(token) != nil && phone.access.Has(ReceiveFiles) && now.Sub(phone.lastSeen) < presenceLifetime {
			devices = append(devices, phone.device)
		}
	}
	slices.SortFunc(devices, func(a, b Device) int { return cmp.Compare(a.ID, b.ID) })
	return devices
}

func (phone *phoneSession) canFile(kind fileKind, target string) bool {
	if kind == scanTextFile {
		return phone.access.Has(UseInput)
	}
	return phone.access.Has(SendFiles) && (target == "folder" || phone.access.Has(UseInput))
}

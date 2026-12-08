//go:build !windows

package receiver

import "bytes"

// The containing directory is owner-only and the identity file has mode 0600.
func protectLANKey(data []byte) ([]byte, error)   { return bytes.Clone(data), nil }
func unprotectLANKey(data []byte) ([]byte, error) { return bytes.Clone(data), nil }

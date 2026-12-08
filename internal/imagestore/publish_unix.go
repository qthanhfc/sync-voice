//go:build !windows

package imagestore

import "os"

func publish(root *os.Root, staged, final string) error {
	return root.Link(staged, final)
}

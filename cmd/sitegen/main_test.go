package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBuildRendersPagesAndCopiesAssets(t *testing.T) {
	source := t.TempDir()
	output := filepath.Join(t.TempDir(), "dist")
	stations, err := json.Marshal([]station{{ID: 1, URL: "https://radio.example/stream", Name: "Test Radio"}})
	if err != nil { t.Fatal(err) }
	if err := os.WriteFile(filepath.Join(source, "stations.json"), stations, 0o644); err != nil { t.Fatal(err) }
	if err := os.WriteFile(filepath.Join(source, "live_streams.sii"), []byte("SiiNunit {}"), 0o644); err != nil { t.Fatal(err) }
	for _, name := range siteFiles {
		if name == "stations.json" || name == "live_streams.sii" { continue }
		if err := os.WriteFile(filepath.Join(source, name), []byte("asset:"+name), 0o644); err != nil { t.Fatal(err) }
	}
	if err := build(source, output); err != nil { t.Fatalf("build failed: %v", err) }
	checks := map[string][]string{
		"index.html": {"<title>American Truck Radio</title>", "name=\"description\""},
		"help.html": {"<title>Help · American Truck Radio</title>", "station reports"},
		"contacts.html": {"<title>Contacts · American Truck Radio</title>", "send a message"},
	}
	for name, fragments := range checks {
		content, err := os.ReadFile(filepath.Join(output, name))
		if err != nil { t.Fatalf("read generated %s: %v", name, err) }
		for _, fragment := range fragments {
			if !strings.Contains(string(content), fragment) { t.Errorf("%s does not contain %q", name, fragment) }
		}
	}
	for _, name := range []string{"admin.html", "live_streams.sii"} {
		if _, err := os.Stat(filepath.Join(output, name)); err != nil { t.Errorf("%s was not copied: %v", name, err) }
	}
}

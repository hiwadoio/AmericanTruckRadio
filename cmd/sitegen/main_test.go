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
	stations, err := json.Marshal([]station{{ID: 1, URL: "https://radio.example/stream", Name: "Test Radio", Country: "USA"}})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(source, "stations.json"), stations, 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(source, "live_streams.sii"), []byte("SiiNunit {}"), 0o644); err != nil {
		t.Fatal(err)
	}
	for _, name := range siteFiles {
		if name == "stations.json" || name == "live_streams.sii" {
			continue
		}
		body := "asset:" + name
		if name == "site-content.json" {
			body = `{"version":"v1.0.0","meta":{"titleEn":"Test ATR","descriptionEn":"Test description","keywords":"radio, ATS","themeColor":"#123456"}}`
		}
		if err := os.WriteFile(filepath.Join(source, name), []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if err := build(source, output); err != nil {
		t.Fatalf("build failed: %v", err)
	}

	for _, name := range []string{"index.html", "help.html", "contacts.html"} {
		page, err := os.ReadFile(filepath.Join(output, name))
		if err != nil {
			t.Fatalf("read generated %s: %v", name, err)
		}
		html := string(page)
		if !strings.Contains(html, "<title>Test ATR</title>") {
			t.Errorf("%s does not use the editable SEO title", name)
		}
		if !strings.Contains(html, `name="description" content="Test description"`) {
			t.Errorf("%s does not use the editable SEO description", name)
		}
	}
	index, err := os.ReadFile(filepath.Join(output, "index.html"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(index), "1 hand-picked internet radio stations") {
		t.Error("index.html does not use the station count from stations.json")
	}
	browserContent, err := os.ReadFile(filepath.Join(output, "site-content.js"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(browserContent), "window.SITE_CONTENT =") || !strings.Contains(string(browserContent), "Test ATR") {
		t.Error("site-content.js was not generated from site-content.json")
	}
	catalogBytes, err := os.ReadFile(filepath.Join(output, "station-catalog.json"))
	if err != nil {
		t.Fatal(err)
	}
	var catalog stationCatalog
	if err := json.Unmarshal(catalogBytes, &catalog); err != nil {
		t.Fatalf("station-catalog.json is invalid: %v", err)
	}
	if catalog.StationCount != 1 || catalog.CountryCount != 1 || len(catalog.Genres) != 0 {
		t.Fatalf("unexpected generated catalog metadata: %#v", catalog)
	}
	for _, name := range []string{"admin.html", "live_streams.sii", "stations.json", "site-content.json", "site-content.js", "station-catalog.json"} {
		if _, err := os.Stat(filepath.Join(output, name)); err != nil {
			t.Errorf("%s was not copied: %v", name, err)
		}
	}
}

func TestLoadStationsRejectsDuplicateIDs(t *testing.T) {
	path := filepath.Join(t.TempDir(), "stations.json")
	body := `[{"id":1,"url":"https://radio.example/a","name":"A"},{"id":1,"url":"https://radio.example/b","name":"B"}]`
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := loadStations(path); err == nil || !strings.Contains(err.Error(), "duplicate station id") {
		t.Fatalf("expected duplicate ID error, got %v", err)
	}
}

func TestLoadStationsRejectsNonHTTPStreamURL(t *testing.T) {
	path := filepath.Join(t.TempDir(), "stations.json")
	body := `[{"id":1,"url":"javascript:alert(1)","name":"Invalid"}]`
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := loadStations(path); err == nil || !strings.Contains(err.Error(), "invalid HTTP(S) stream URL") {
		t.Fatalf("expected invalid stream URL error, got %v", err)
	}
}

func TestLoadSiteContentAppliesSEOSettings(t *testing.T) {
	path := filepath.Join(t.TempDir(), "site-content.json")
	body := `{"version":"v2.0.0","meta":{"titleEn":"ATR test","titleRu":"ATR тест","descriptionEn":"English description","descriptionRu":"Описание","keywords":"radio, ATS","themeColor":"#123456"}}`
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	content, err := loadSiteContent(path)
	if err != nil {
		t.Fatalf("loadSiteContent() error = %v", err)
	}
	if content.Version != "v2.0.0" || content.Meta.TitleEN != "ATR test" || content.Meta.ThemeColor != "#123456" {
		t.Fatalf("unexpected site content: %#v", content)
	}
}

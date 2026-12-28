package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

type station struct {
	ID          int    `json:"id"`
	URL         string `json:"url"`
	Name        string `json:"name"`
	DisplayName string `json:"displayName"`
}

var siteFiles = []string{
	"index.html",
	"admin.html",
	"stations.json",
	"styles.css",
	"app.js",
	"site-content.js",
	"site-runtime.js",
	"favicon.svg",
	"help.html",
	"contacts.html",
	"live_streams.sii",
}

func main() {
	source := flag.String("source", ".", "directory containing the current static site")
	output := flag.String("output", "dist", "directory for the generated GitHub Pages site")
	flag.Parse()

	if err := build(*source, *output); err != nil {
		fmt.Fprintln(os.Stderr, "site build failed:", err)
		os.Exit(1)
	}
}

func build(source, output string) error {
	sourceAbs, err := filepath.Abs(source)
	if err != nil {
		return fmt.Errorf("resolve source directory: %w", err)
	}
	outputAbs, err := filepath.Abs(output)
	if err != nil {
		return fmt.Errorf("resolve output directory: %w", err)
	}
	if sourceAbs == outputAbs {
		return fmt.Errorf("output directory must not be the source directory")
	}
	if rel, err := filepath.Rel(outputAbs, sourceAbs); err == nil && rel != "." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)) && rel != ".." {
		return fmt.Errorf("output directory must not contain the source directory")
	}

	if err := validateStations(filepath.Join(sourceAbs, "stations.json")); err != nil {
		return err
	}
	siiInfo, err := os.Stat(filepath.Join(sourceAbs, "live_streams.sii"))
	if err != nil {
		return fmt.Errorf("live_streams.sii is unavailable: %w", err)
	}
	if siiInfo.Size() == 0 {
		return fmt.Errorf("live_streams.sii is empty")
	}

	if err := os.RemoveAll(outputAbs); err != nil {
		return fmt.Errorf("clean output directory: %w", err)
	}
	if err := os.MkdirAll(outputAbs, 0o755); err != nil {
		return fmt.Errorf("create output directory: %w", err)
	}

	for _, name := range siteFiles {
		src := filepath.Join(sourceAbs, name)
		dst := filepath.Join(outputAbs, name)
		if err := copyFile(src, dst); err != nil {
			return fmt.Errorf("publish %s: %w", name, err)
		}
	}

	fmt.Printf("Built GitHub Pages site: %d static files -> %s\n", len(siteFiles), outputAbs)
	return nil
}

func validateStations(path string) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("read stations.json: %w", err)
	}

	var stations []station
	if err := json.Unmarshal(data, &stations); err != nil {
		return fmt.Errorf("stations.json is not a valid station array: %w", err)
	}
	if len(stations) == 0 {
		return fmt.Errorf("stations.json contains no stations")
	}

	ids := make(map[int]struct{}, len(stations))
	for i, item := range stations {
		if _, exists := ids[item.ID]; exists {
			return fmt.Errorf("stations.json: duplicate station id %d at item %d", item.ID, i+1)
		}
		ids[item.ID] = struct{}{}
		if strings.TrimSpace(item.Name) == "" {
			return fmt.Errorf("stations.json: station at item %d has no name", i+1)
		}
		if strings.TrimSpace(item.URL) == "" {
			return fmt.Errorf("stations.json: station at item %d has no stream URL", i+1)
		}
	}

	fmt.Printf("Validated stations.json: %d stations\n", len(stations))
	return nil
}

func copyFile(source, destination string) error {
	in, err := os.Open(source)
	if err != nil {
		return err
	}
	defer in.Close()

	if err := os.MkdirAll(filepath.Dir(destination), 0o755); err != nil {
		return err
	}
	out, err := os.OpenFile(destination, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	_, copyErr := io.Copy(out, in)
	closeErr := out.Close()
	if copyErr != nil {
		return copyErr
	}
	return closeErr
}

package main

import (
	"embed"
	"encoding/json"
	"flag"
	"fmt"
	"html/template"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strings"
)

//go:embed templates/*.html
var pageTemplates embed.FS

var siteFiles = []string{
	"admin.html",
	"stations.json",
	"styles.css",
	"app.js",
	"site-runtime.js",
	"site-content.json",
		"favicon.svg",
	"live_streams.sii",
}

type station struct {
	ID          int    `json:"id"`
	URL         string `json:"url"`
	Name        string `json:"name"`
	DisplayName string `json:"displayName"`
	Genre       string `json:"genre"`
	Language    string `json:"language"`
	Bitrate     string `json:"bitrate"`
	Country     string `json:"country"`
}

type stationCatalog struct {
	Stations     []station `json:"stations"`
	Countries    []string  `json:"countries"`
	Genres       []string  `json:"genres"`
	StationCount int       `json:"stationCount"`
	CountryCount int       `json:"countryCount"`
}

type siteContent struct {
	Version    string          `json:"version"`
	Coming     map[string]comingLocale `json:"coming"`
	Navigation []navigationItem `json:"navigation"`
	Meta       siteMeta        `json:"meta"`
}

type siteMeta struct {
	TitleEN       string `json:"titleEn"`
	TitleRU       string `json:"titleRu"`
	DescriptionEN string `json:"descriptionEn"`
	DescriptionRU string `json:"descriptionRu"`
	Keywords      string `json:"keywords"`
	OGImage       string `json:"ogImage"`
	ThemeColor    string `json:"themeColor"`
}

type comingItem struct {
	Title  string `json:"title"`
	Status string `json:"status"`
}

type comingLocale struct {
	Tag         string       `json:"tag"`
	Description string       `json:"description"`
	Items       []comingItem `json:"items"`
}

type navigationItem struct {
	ID       string `json:"id"`
	EN       string `json:"en"`
	RU       string `json:"ru"`
	Href     string `json:"href"`
	Kind     string `json:"kind"`
	Style    string `json:"style"`
	Visible  bool   `json:"visible"`
	External bool   `json:"external"`
}

type pageData struct {
	Title        string
	Version      string
	Coming       comingLocale
	Description  string
	Keywords     string
	ThemeColor   string
	OGImage      string
	StationCount int
	Navigation   []navigationItem
	IsHome       bool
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

	stations, err := loadStations(filepath.Join(sourceAbs, "stations.json"))
	if err != nil {
		return err
	}
	content, err := loadSiteContent(filepath.Join(sourceAbs, "site-content.json"))
	if err != nil {
		return err
	}
	siiData, err := os.ReadFile(filepath.Join(sourceAbs, "live_streams.sii"))
	if err != nil { return fmt.Errorf("read live_streams.sii: %w", err) }
	siiStations, siiWarnings, err := parseSIIStations(string(siiData))
	if err != nil { return fmt.Errorf("live_streams.sii validation failed: %w", err) }
	for _, warning := range siiWarnings { fmt.Fprintln(os.Stderr, "WARNING:", warning) }
	if !reflect.DeepEqual(stations, siiStations) { return fmt.Errorf("stations.json does not match live_streams.sii; regenerate the catalog from the admin panel before publishing") }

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

	if err := writeBrowserSiteContent(outputAbs, content); err != nil {
		return err
	}
	if err := writeStationCatalog(outputAbs, stations); err != nil {
		return err
	}

	if err := renderPages(outputAbs, content, len(stations)); err != nil {
		return err
	}

	fmt.Printf("Built GitHub Pages site: %d stations, %d copied assets + 3 Go-rendered pages -> %s\n", len(stations), len(siteFiles), outputAbs)
	return nil
}

func loadStations(path string) ([]station, error) {
	data, err := os.ReadFile(path)
	if err != nil { return nil, fmt.Errorf("read stations.json: %w", err) }
	var stations []station
	if err := json.Unmarshal(data, &stations); err != nil { return nil, fmt.Errorf("stations.json is not a valid station array: %w", err) }
	normalized, warnings, err := normalizeStations(stations)
	if err != nil { return nil, fmt.Errorf("stations.json validation failed: %w", err) }
	for _, warning := range warnings { fmt.Fprintln(os.Stderr, "WARNING:", warning) }
	fmt.Printf("Validated stations.json: %d stations\n", len(normalized))
	return normalized, nil
}
func buildStationCatalog(stations []station) stationCatalog {
	countries := make(map[string]struct{})
	genres := make(map[string]struct{})
	for _, item := range stations {
		if country := strings.TrimSpace(item.Country); country != "" {
			countries[country] = struct{}{}
		}
		for _, rawGenre := range strings.Split(item.Genre, ",") {
			if genre := strings.TrimSpace(rawGenre); genre != "" {
				genres[genre] = struct{}{}
			}
		}
	}

	countryList := make([]string, 0, len(countries))
	for country := range countries {
		countryList = append(countryList, country)
	}
	genreList := make([]string, 0, len(genres))
	for genre := range genres {
		genreList = append(genreList, genre)
	}
	sort.Strings(countryList)
	sort.Strings(genreList)

	return stationCatalog{
		Stations: stations, Countries: countryList, Genres: genreList,
		StationCount: len(stations), CountryCount: len(countryList),
	}
}

func writeStationCatalog(output string, stations []station) error {
	data, err := json.MarshalIndent(buildStationCatalog(stations), "", "  ")
	if err != nil {
		return fmt.Errorf("serialize station catalog: %w", err)
	}
	path := filepath.Join(output, "station-catalog.json")
	if err := os.WriteFile(path, data, 0o644); err != nil {
		return fmt.Errorf("write generated station-catalog.json: %w", err)
	}
	fmt.Printf("Generated station-catalog.json: %d stations, %d countries\n", len(stations), len(buildStationCatalog(stations).Countries))
	return nil
}

func loadSiteContent(path string) (siteContent, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return siteContent{}, fmt.Errorf("read site-content.json: %w", err)
	}

	var content siteContent
	if err := json.Unmarshal(data, &content); err != nil {
		return siteContent{}, fmt.Errorf("site-content.json is not valid JSON: %w", err)
	}

	content.Meta = applyMetaDefaults(content.Meta)
	if err := validateSiteContent(&content); err != nil { return siteContent{}, err }
	fmt.Println("Loaded and validated canonical site-content.json")
	return content, nil
}

// validateSiteContent rejects incomplete or unsafe editable content before publication.
func validateSiteContent(content *siteContent) error {
	content.Version = strings.TrimSpace(content.Version)
	if content.Version == "" || len(content.Version) > 40 { return fmt.Errorf("site-content.json must define a mod version of 1–40 characters") }
	if len(content.Navigation) == 0 { return fmt.Errorf("site-content.json must define at least one navigation item") }
	seenIDs := make(map[string]struct{}, len(content.Navigation))
	for i := range content.Navigation {
		item := &content.Navigation[i]
		item.ID, item.EN, item.RU = strings.TrimSpace(item.ID), strings.TrimSpace(item.EN), strings.TrimSpace(item.RU)
		item.Href, item.Kind, item.Style = strings.TrimSpace(item.Href), strings.TrimSpace(item.Kind), strings.TrimSpace(item.Style)
		if item.ID == "" || item.EN == "" || item.RU == "" { return fmt.Errorf("navigation item %d must define id, en and ru", i+1) }
		if _, exists := seenIDs[item.ID]; exists { return fmt.Errorf("navigation item %q has a duplicate id", item.ID) }
		seenIDs[item.ID] = struct{}{}
		if item.Kind == "" { item.Kind = "link" }
		if item.Kind != "link" && item.Kind != "request" && item.Kind != "broken" { return fmt.Errorf("navigation item %q has unsupported kind %q", item.ID, item.Kind) }
		if item.Href == "" || strings.ContainsAny(item.Href, "\r\n") { return fmt.Errorf("navigation item %q must define a valid href", item.ID) }
		parsed, err := url.Parse(item.Href)
		if err != nil { return fmt.Errorf("navigation item %q has an invalid href: %w", item.ID, err) }
		if item.External {
			if parsed.Scheme != "https" || parsed.Host == "" { return fmt.Errorf("external navigation item %q must use an absolute HTTPS URL", item.ID) }
		} else if parsed.Scheme != "" || strings.HasPrefix(item.Href, "//") {
			return fmt.Errorf("internal navigation item %q must use a relative URL", item.ID)
		}
		if item.Kind != "link" && item.External { return fmt.Errorf("action navigation item %q cannot be external", item.ID) }
	}
	for _, locale := range []string{"en", "ru"} {
		coming, ok := content.Coming[locale]
		if !ok { return fmt.Errorf("site-content.json must define coming content for %q", locale) }
		if strings.TrimSpace(coming.Tag) == "" || strings.TrimSpace(coming.Description) == "" { return fmt.Errorf("coming content for %q must define tag and description", locale) }
		for i, item := range coming.Items { if strings.TrimSpace(item.Title) == "" || strings.TrimSpace(item.Status) == "" { return fmt.Errorf("coming item %d for %q must define title and status", i+1, locale) } }
	}
	if strings.TrimSpace(content.Meta.TitleEN) == "" || strings.TrimSpace(content.Meta.DescriptionEN) == "" || strings.TrimSpace(content.Meta.TitleRU) == "" || strings.TrimSpace(content.Meta.DescriptionRU) == "" { return fmt.Errorf("site-content.json must define English and Russian SEO titles and descriptions") }
	return nil
}

func writeBrowserSiteContent(output string, content siteContent) error {
	data, err := json.MarshalIndent(content, "", "  ")
	if err != nil {
		return fmt.Errorf("serialize browser site content: %w", err)
	}
	source := "/* Generated from site-content.json by the Go site generator. Do not edit directly. */\nwindow.SITE_CONTENT = " + string(data) + ";\n"
	path := filepath.Join(output, "site-content.js")
	if err := os.WriteFile(path, []byte(source), 0o644); err != nil {
		return fmt.Errorf("write generated site-content.js: %w", err)
	}
	fmt.Println("Generated browser-compatible site-content.js from JSON")
	return nil
}

func applyMetaDefaults(meta siteMeta) siteMeta {
	defaults := siteMeta{
		TitleEN:       "American Truck Radio",
		TitleRU:       "American Truck Radio",
		DescriptionEN: "American Truck Radio — internet radio stations for the open roads of American Truck Simulator.",
		DescriptionRU: "American Truck Radio — интернет-радиостанции для дорог American Truck Simulator.",
		Keywords:      "American Truck Radio, American Truck Simulator, ATS radio, internet radio, truck simulator",
		ThemeColor:    "#18251f",
	}
	if strings.TrimSpace(meta.TitleEN) == "" { meta.TitleEN = defaults.TitleEN }
	if strings.TrimSpace(meta.TitleRU) == "" { meta.TitleRU = defaults.TitleRU }
	if strings.TrimSpace(meta.DescriptionEN) == "" { meta.DescriptionEN = defaults.DescriptionEN }
	if strings.TrimSpace(meta.DescriptionRU) == "" { meta.DescriptionRU = defaults.DescriptionRU }
	if strings.TrimSpace(meta.Keywords) == "" { meta.Keywords = defaults.Keywords }
	if strings.TrimSpace(meta.ThemeColor) == "" { meta.ThemeColor = defaults.ThemeColor }
	return meta
}


func cleanNavigationURLs(items []navigationItem) []navigationItem {
	clean := append([]navigationItem(nil), items...)
	for i := range clean {
		if clean[i].External { continue }
		switch strings.TrimSpace(clean[i].Href) {
		case "./index.html", "index.html", "./index.html#directory": clean[i].Href = "./"
		case "./help.html", "help.html": clean[i].Href = "./help/"
		case "./contacts.html", "contacts.html": clean[i].Href = "./contacts/"
		case "./admin.html", "admin.html": clean[i].Href = "./admin/"
		}
	}
	return clean
}

func renderPages(output string, content siteContent, stationCount int) error {
	meta := content.Meta
	navigation := cleanNavigationURLs(content.Navigation)
	tmpl, err := templateParse()
	if err != nil {
		return err
	}

	data := pageData{
		Title:        meta.TitleEN,
		Version:      content.Version,
		Coming:       content.Coming["en"],
		Description:  meta.DescriptionEN,
		Keywords:     meta.Keywords,
		ThemeColor:   meta.ThemeColor,
		OGImage:      meta.OGImage,
		StationCount: stationCount,
		Navigation: navigation,
	}
	pages := []struct { output, template string; data pageData }{
		{output:"index.html", template:"index.html", data:pageData{Title:data.Title, Description:data.Description, Keywords:data.Keywords, ThemeColor:data.ThemeColor, OGImage:data.OGImage, StationCount:stationCount, Navigation:navigation, Version:content.Version, Coming:content.Coming["en"], IsHome:true}},
		{output:"help/index.html", template:"help.html", data:data},
		{output:"contacts/index.html", template:"contacts.html", data:data},
		{output:"help.html", template:"help.html", data:data},
		{output:"contacts.html", template:"contacts.html", data:data},
	}
	for _, item := range pages {
		destination := filepath.Join(output, item.output)
		if err := os.MkdirAll(filepath.Dir(destination), 0o755); err != nil { return fmt.Errorf("create page directory %s: %w", item.output, err) }
		file, err := os.Create(destination)
		if err != nil { return fmt.Errorf("create generated page %s: %w", item.output, err) }
		err = tmpl.ExecuteTemplate(file, item.template, item.data)
		closeErr := file.Close()
		if err != nil { return fmt.Errorf("render page %s: %w", item.output, err) }
		if closeErr != nil { return fmt.Errorf("close page %s: %w", item.output, closeErr) }
	}
	adminBytes, err := os.ReadFile(filepath.Join(output, "admin.html"))
	if err != nil { return fmt.Errorf("read admin page: %w", err) }
	adminHTML := strings.Replace(string(adminBytes), "<head>", "<head>\n<base href=\"/AmericanTruckRadio/\">", 1)
	adminRoute := filepath.Join(output, "admin", "index.html")
	if err := os.MkdirAll(filepath.Dir(adminRoute), 0o755); err != nil { return fmt.Errorf("create admin route: %w", err) }
	if err := os.WriteFile(adminRoute, []byte(adminHTML), 0o644); err != nil { return fmt.Errorf("publish clean admin route: %w", err) }
	fmt.Println("Rendered clean routes /, /help/, /contacts/, /admin/; legacy .html aliases retained")
	return nil
}

func templateParse() (*template.Template, error) {
	tmpl, err := template.ParseFS(pageTemplates, "templates/*.html")
	if err != nil {
		return nil, fmt.Errorf("parse page templates: %w", err)
	}
	return tmpl, nil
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

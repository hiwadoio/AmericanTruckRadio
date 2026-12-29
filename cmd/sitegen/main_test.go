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
	stations, err := json.Marshal([]station{{ID: 0, URL: "https://radio.example/stream", Name: "Test Radio [USA]", DisplayName: "Test Radio", Genre: "Rock", Language: "EN", Bitrate: "128", Country: "USA"}})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(source, "stations.json"), stations, 0o644); err != nil {
		t.Fatal(err)
	}
	siiFixture := "SiiNunit\n{\nlive_stream_def : _nameless.test {\n stream_data: 1\n stream_data[0]: \"https://radio.example/stream|Test Radio [USA]|Rock|EN|128|0\"\n}\n}"
	if err := os.WriteFile(filepath.Join(source, "live_streams.sii"), []byte(siiFixture), 0o644); err != nil { t.Fatal(err) }
	for _, name := range siteFiles {
		if name == "stations.json" || name == "live_streams.sii" {
			continue
		}
		body := "asset:" + name
		if name == "site-content.json" {
			body = `{"version":"v1.0.0","coming":{"en":{"tag":"IN THE WORKS","description":"English coming soon","items":[{"title":"New country stations","status":"Under review"}]},"ru":{"tag":"В РАБОТЕ","description":"Скоро","items":[{"title":"Новые станции","status":"На проверке"}]}},"navigation":[{"id":"home","en":"Home","ru":"Главная","href":"./","kind":"link","style":"nav-home","visible":true}],"meta":{"titleEn":"Test ATR","descriptionEn":"Test description","keywords":"radio, ATS","themeColor":"#123456"},"pageMeta":{"help":{"titleEn":"Test Help","titleRu":"Тест: помощь","descriptionEn":"Help description","descriptionRu":"Описание помощи","keywords":"help, ATS","ogImage":""},"contacts":{"titleEn":"Test Contacts","titleRu":"Тест: контакты","descriptionEn":"Contacts description","descriptionRu":"Описание контактов","keywords":"contacts, ATS","ogImage":""}}}`
		}
		path := filepath.Join(source, siteSourcePath(name))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil { t.Fatal(err) }
		if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	assetPath := filepath.Join(source, "assets", "images", "workshop-ats.webp")
	assetBytes := []byte("local-image-fixture")
	if err := os.MkdirAll(filepath.Dir(assetPath), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(assetPath, assetBytes, 0o644); err != nil {
		t.Fatal(err)
	}

	if err := build(source, output); err != nil {
		t.Fatalf("build failed: %v", err)
	}
	publishedAsset, err := os.ReadFile(filepath.Join(output, "assets", "images", "workshop-ats.webp"))
	if err != nil {
		t.Fatalf("local nested asset was not published: %v", err)
	}
	if string(publishedAsset) != string(assetBytes) {
		t.Fatal("published static asset content differs from source")
	}

	expectedSEO := map[string]struct{ title, description, canonical string }{
		"index.html": {"Test ATR", "Test description", "https://hiwadoio.github.io/AmericanTruckRadio/"},
		"help.html": {"Test Help", "Help description", "https://hiwadoio.github.io/AmericanTruckRadio/help/"},
		"contacts.html": {"Test Contacts", "Contacts description", "https://hiwadoio.github.io/AmericanTruckRadio/contacts/"},
	}
	for name, expected := range expectedSEO {
		page, err := os.ReadFile(filepath.Join(output, name))
		if err != nil { t.Fatalf("read generated %s: %v", name, err) }
		html := string(page)
		if !strings.Contains(html, "<title>"+expected.title+"</title>") { t.Errorf("%s does not use the editable SEO title", name) }
		if !strings.Contains(html, `name="description" content="`+expected.description+`"`) { t.Errorf("%s does not use the editable SEO description", name) }
		if !strings.Contains(html, `rel="canonical" href="`+expected.canonical+`"`) { t.Errorf("%s does not use its canonical URL", name) }
	}
	for _, route := range []string{"help/index.html", "contacts/index.html", "admin/index.html"} {
		if _, err := os.Stat(filepath.Join(output, route)); err != nil { t.Errorf("clean route %s missing: %v", route, err) }
	}
	adminPage, err := os.ReadFile(filepath.Join(output, "admin", "index.html"))
	if err != nil { t.Fatal(err) }
	adminHTML := string(adminPage)
	for _, expected := range []string{`<base href="/AmericanTruckRadio/">`, `href="./web/admin/admin-theme.css`, `src="./web/admin/admin.js`, `id="loginForm"`, `id="adminSidebar"`, `id="mobileMenu"`, `data-tab="overview"`, `data-tab="content"`, `data-content-panel="translations"`, `class="sidebar"`} {
		if !strings.Contains(adminHTML, expected) { t.Errorf("generated admin page missing %q", expected) }
	}
	if strings.Contains(adminHTML, "<style") || strings.Contains(adminHTML, "<script>") { t.Error("admin page still contains inline CSS or JavaScript") }
	if _, err := os.Stat(filepath.Join(output, "admin.html")); !os.IsNotExist(err) { t.Error("legacy root admin.html should not be published") }
	for _, asset := range []string{"web/admin/admin.js"} {
		if _, err := os.Stat(filepath.Join(output, asset)); err != nil { t.Errorf("admin asset %s missing: %v", asset, err) }
	}
for _,route:=range []string{"help/index.html","contacts/index.html"}{p,err:=os.ReadFile(filepath.Join(output,route));if err!=nil{t.Fatal(err)};if !strings.Contains(string(p),`id="issueModal"`){t.Errorf("%s missing issue modal",route)};if !strings.Contains(string(p),`<base href="/AmericanTruckRadio/">`){t.Errorf("%s missing base href",route)}}
index, err := os.ReadFile(filepath.Join(output, "index.html"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(index), "class=\"nav-home") {
		t.Error("Go-rendered Home link lost its navigation class")
	}
	if !strings.Contains(string(index), `data-nav-label data-en="Home" data-ru="Главная"`) {
		t.Error("index.html does not render editable navigation from site-content.json")
	}
	if !strings.Contains(string(index), "New country stations") || !strings.Contains(string(index), "Under review") {
		t.Error("index.html does not render editable coming-soon content from site-content.json")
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
	if catalog.StationCount != 1 || catalog.CountryCount != 1 || len(catalog.Genres) != 1 || catalog.Genres[0] != "Rock" {
		t.Fatalf("unexpected generated catalog metadata: %#v", catalog)
	}
	for _, name := range []string{"live_streams.sii", "stations.json", "site-content.json", "site-content.js", "station-catalog.json", "web/admin/admin.js"} {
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
	body := `{"version":"v2.0.0","coming":{"en":{"tag":"WORKS","description":"English","items":[{"title":"Example","status":"Pending"}]},"ru":{"tag":"РАБОТЫ","description":"Русский","items":[{"title":"Example","status":"Pending"}]}},"navigation":[{"id":"home","en":"Home","ru":"Главная","href":"./","kind":"link","style":"nav-home","visible":true}],"meta":{"titleEn":"ATR test","titleRu":"ATR тест","descriptionEn":"English description","descriptionRu":"Описание","keywords":"radio, ATS","themeColor":"#123456"}}`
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

func TestNormalizeStationsCanonicalizesFields(t *testing.T) {
	input := []station{{ID: 1, URL: " https://radio.example/live ", Name: "Radio [USA]", Genre: " Rock , rock, Jazz ", Language: "en", Bitrate: "0128"}}
	got, warnings, err := normalizeStations(input)
	if err != nil { t.Fatal(err) }
	if got[0].URL != "https://radio.example/live" || got[0].Genre != "Rock, Jazz" || got[0].Language != "EN" || got[0].Bitrate != "128" || got[0].Country != "USA" || got[0].DisplayName != "Radio" { t.Fatalf("unexpected normalized station: %#v", got[0]) }
	if len(warnings) != 0 { t.Fatalf("unexpected warnings: %#v", warnings) }
}

func TestNormalizeStationsReportsOptionalCountryAndHTTPWarning(t *testing.T) {
	input := []station{{ID: 0, URL: "http://radio.example/live", Name: "Test Radio", Genre: "Rock", Language: "EN", Bitrate: "128"}}
	_, warnings, err := normalizeStations(input)
	if err != nil { t.Fatal(err) }
	if len(warnings) != 2 { t.Fatalf("expected country and HTTP warnings, got %#v", warnings) }
}

func TestParseSIIStationsValidatesAndNormalizesFields(t *testing.T) {
	source := "SiiNunit\n{\nlive_stream_def : _nameless.test {\n stream_data: 1\n stream_data[0]: \"https://radio.example/live|Radio [USA]| Rock , Jazz |en|0128|0\"\n}\n}"
	stations, warnings, err := parseSIIStations(source)
	if err != nil { t.Fatal(err) }
	if len(stations) != 1 || stations[0].Language != "EN" || stations[0].Genre != "Rock, Jazz" || stations[0].Bitrate != "128" { t.Fatalf("unexpected stations: %#v", stations) }
	if len(warnings) != 0 { t.Fatalf("unexpected warnings: %#v", warnings) }
}

func TestParseSIIStationsRejectsDuplicateURLs(t *testing.T) {
	source := "SiiNunit\n{\nlive_stream_def : _nameless.test {\n stream_data: 2\n stream_data[0]: \"https://radio.example/live|Radio A [USA]|Rock|EN|128|0\"\n stream_data[1]: \"https://radio.example/live|Radio B [USA]|Jazz|EN|128|0\"\n}\n}"
	_, _, err := parseSIIStations(source)
	if err == nil || !strings.Contains(err.Error(), "duplicate stream URL") { t.Fatalf("expected duplicate URL error, got %v", err) }
}

func TestParseSIIStationsRejectsIndexGaps(t *testing.T) {
	source := "SiiNunit\n{\nlive_stream_def : _nameless.test {\n stream_data: 1\n stream_data[1]: \"https://radio.example/live|Radio [USA]|Rock|EN|128|0\"\n}\n}"
	_, _, err := parseSIIStations(source)
	if err == nil || !strings.Contains(err.Error(), "indices must be sequential") { t.Fatalf("expected index validation error, got %v", err) }
}

func TestBuildRejectsStationsJSONThatDiffersFromSII(t *testing.T) {
	source := t.TempDir()
	output := filepath.Join(t.TempDir(), "dist")
	stations, _ := json.Marshal([]station{{ID: 0, URL: "https://radio.example/stream", Name: "Radio [USA]", DisplayName: "Radio", Genre: "Rock", Language: "EN", Bitrate: "128", Country: "USA"}})
	_ = os.WriteFile(filepath.Join(source, "stations.json"), stations, 0o644)
	sii := "SiiNunit\n{\nlive_stream_def : _nameless.test {\n stream_data: 1\n stream_data[0]: \"https://radio.example/other|Radio [USA]|Rock|EN|128|0\"\n}\n}"
	_ = os.WriteFile(filepath.Join(source, "live_streams.sii"), []byte(sii), 0o644)
	content := []byte("{\"version\":\"v1.0.0\",\"coming\":{\"en\":{\"tag\":\"WORKS\",\"description\":\"English\",\"items\":[{\"title\":\"Example\",\"status\":\"Pending\"}]},\"ru\":{\"tag\":\"РАБОТЫ\",\"description\":\"Русский\",\"items\":[{\"title\":\"Example\",\"status\":\"Pending\"}]}},\"navigation\":[{\"id\":\"home\",\"en\":\"Home\",\"ru\":\"Главная\",\"href\":\"./\",\"kind\":\"link\",\"style\":\"nav-home\",\"visible\":true}],\"meta\":{\"titleEn\":\"Test\",\"descriptionEn\":\"Test\"}}")
	_ = os.WriteFile(filepath.Join(source, "site-content.json"), content, 0o644)
	if err := build(source, output); err == nil || !strings.Contains(err.Error(), "does not match live_streams.sii") {
		t.Fatalf("expected source-of-truth mismatch error, got %v", err)
	}
}


func TestLoadSiteContentRejectsUnsafeOrDuplicateNavigation(t *testing.T) {
	base := `{"version":"v1.0.0","coming":{"en":{"tag":"WORKS","description":"English","items":[{"title":"Example","status":"Pending"}]},"ru":{"tag":"РАБОТЫ","description":"Русский","items":[{"title":"Example","status":"Pending"}]}},"navigation":[{"id":"home","en":"Home","ru":"Главная","href":"./","kind":"link","visible":true},{"id":"home","en":"Again","ru":"Снова","href":"javascript:alert(1)","kind":"link","visible":true}],"meta":{"titleEn":"ATR","titleRu":"ATR","descriptionEn":"English","descriptionRu":"Русский"}}`
	path := filepath.Join(t.TempDir(), "site-content.json")
	if err := os.WriteFile(path, []byte(base), 0o600); err != nil { t.Fatal(err) }
	if _, err := loadSiteContent(path); err == nil || !strings.Contains(err.Error(), "duplicate id") { t.Fatalf("expected duplicate navigation id error, got %v", err) }
	unsafe := strings.Replace(base, `"id":"home","en":"Again"`, `"id":"unsafe","en":"Again"`, 1)
	if err := os.WriteFile(path, []byte(unsafe), 0o600); err != nil { t.Fatal(err) }
	if _, err := loadSiteContent(path); err == nil || !strings.Contains(err.Error(), "relative URL") { t.Fatalf("expected unsafe navigation URL error, got %v", err) }
}

func TestLoadSiteContentRequiresBothComingLocales(t *testing.T) {
	path := filepath.Join(t.TempDir(), "site-content.json")
	body := `{"version":"v1.0.0","coming":{"en":{"tag":"WORKS","description":"English","items":[{"title":"Example","status":"Pending"}]}},"navigation":[{"id":"home","en":"Home","ru":"Главная","href":"./","kind":"link","visible":true}],"meta":{"titleEn":"ATR","titleRu":"ATR","descriptionEn":"English","descriptionRu":"Русский"}}`
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil { t.Fatal(err) }
	if _, err := loadSiteContent(path); err == nil || !strings.Contains(err.Error(), `coming content for "ru"`) { t.Fatalf("expected missing Russian coming content error, got %v", err) }
}

func TestInfoTemplatesUseSharedRuntimeAndValidDocumentEnding(t *testing.T) {
	for _, name := range []string{"templates/help.html", "templates/contacts.html"} {
		body, err := pageTemplates.ReadFile(name)
		if err != nil { t.Fatal(err) }
		html := string(body)
		if !strings.Contains(html, `<script src="./site-content.js"></script>`) || !strings.Contains(html, `<script src="./site-runtime.js"></script>`) || !strings.Contains(html, `window.ATR_initInfoPage();</script>`) { t.Errorf("%s does not initialize the shared browser runtime", name) }
		if strings.Count(html, "</html>") != 1 || strings.Index(html, "</html>") < strings.Index(html, `<script src="./site-runtime.js"></script>`) { t.Errorf("%s has scripts outside the document or an invalid closing sequence", name) }
		if strings.Contains(html, `form.addEventListener("submit"`) { t.Errorf("%s duplicates contact form logic instead of using site-runtime.js", name) }
	}
}


func TestLoadSiteContentRejectsInvalidVersionAndSEO(t *testing.T) {
	base := `{"version":"v1.0.0","coming":{"en":{"tag":"WORKS","description":"English","items":[{"title":"One","status":"Pending"}]},"ru":{"tag":"РАБОТЫ","description":"Русский","items":[{"title":"Один","status":"Ожидает"}]}},"navigation":[{"id":"home","en":"Home","ru":"Главная","href":"./","kind":"link","visible":true}],"meta":{"titleEn":"ATR","titleRu":"ATR","descriptionEn":"English","descriptionRu":"Русский","keywords":"radio","ogImage":"","themeColor":"#18251f"}}`
	cases := []struct {
		name, input, want string
	}{
		{"invalid version", strings.Replace(base, `"version":"v1.0.0"`, `"version":"release"`, 1), "semantic version"},
		{"invalid theme color", strings.Replace(base, `"themeColor":"#18251f"`, `"themeColor":"orange"`, 1), "HEX color"},
		{"insecure OG image", strings.Replace(base, `"ogImage":""`, `"ogImage":"http://example.com/preview.png"`, 1), "HTTPS URL"},
	}
	path := filepath.Join(t.TempDir(), "site-content.json")
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if err := os.WriteFile(path, []byte(tc.input), 0o600); err != nil {
				t.Fatal(err)
			}
			if _, err := loadSiteContent(path); err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("expected %q validation error, got %v", tc.want, err)
			}
		})
	}
}

func TestInfoPagesUseSharedTranslationCatalog(t *testing.T) {
	for _, name := range []string{"help.html", "contacts.html"} {
		data, err := pageTemplates.ReadFile("templates/" + name)
		if err != nil {
			t.Fatal(err)
		}
		html := string(data)
		if !strings.Contains(html, `data-i18n="`) || !strings.Contains(html, `src="./translations.js"`) {
			t.Errorf("%s must use the shared translation catalog", name)
		}
		if strings.Contains(html, "data-en=") || strings.Contains(html, "data-ru=") {
			t.Errorf("%s must not keep inline translation dictionaries", name)
		}
	}
	partial, err := pageTemplates.ReadFile("templates/issue-form.html")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(partial), `data-i18n="issueForm.`) {
		t.Fatal("issue form fields must use shared translation keys")
	}
	if !strings.Contains(strings.Join(siteFiles, "\n"), "translations.js") {
		t.Fatal("translations.js must be copied into the generated site")
	}
}

func TestIssueFormUsesSharedBrowserScript(t *testing.T) {
	partial, err := pageTemplates.ReadFile("templates/issue-form.html")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(partial), `<script src="./issue-form.js" defer></script>`) {
		t.Fatal("issue form partial must load the shared issue-form.js controller")
	}
	if strings.Contains(string(partial), `form.addEventListener("submit"`) {
		t.Fatal("issue form logic must not be duplicated inline in the template")
	}
	index, err := pageTemplates.ReadFile("templates/index.html")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(index), `<script src="./issue-form.js" defer></script>`) {
		t.Fatal("homepage must load the shared issue-form.js controller")
	}
	if !strings.Contains(strings.Join(siteFiles, "\n"), "issue-form.js") {
		t.Fatal("issue-form.js must be copied into the generated site")
	}
	for _, asset := range []string{"translations.js", "styles-refinements.css", "styles-pages.css"} {
		if !strings.Contains(strings.Join(siteFiles, "\n"), asset) {
			t.Fatalf("%s must be copied into the generated site", asset)
		}
	}
}

func TestPublicTemplatesUseConsistentStylesheetOrder(t *testing.T) {
	styles := []string{
		`href="./styles.css?v=`,
		`href="./styles-refinements.css?v=`,
		`href="./styles-pages.css?v=`,
	}
	for _, name := range []string{"index.html", "help.html", "contacts.html"} {
		body, err := pageTemplates.ReadFile("templates/" + name)
		if err != nil {
			t.Fatal(err)
		}
		html := string(body)
		previous := -1
		versions := make([]string, 0, len(styles))
		for _, prefix := range styles {
			position := strings.Index(html, prefix)
			if position < 0 || position <= previous {
				t.Errorf("%s must load public stylesheets in base/refinements/pages order", name)
				break
			}
			previous = position
			start := position + len(prefix)
			end := strings.IndexByte(html[start:], '"')
			if end < 0 {
				t.Errorf("%s has an unterminated stylesheet cache version", name)
				break
			}
			versions = append(versions, html[start:start+end])
		}
		if len(versions) == len(styles) && (versions[0] == "" || versions[0] != versions[1] || versions[1] != versions[2]) {
			t.Errorf("%s must use one shared cache version for all public stylesheets; got %v", name, versions)
		}
	}
	admin, err := pageTemplates.ReadFile("templates/admin.html")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(admin), `href="./web/admin/admin-theme.css`) {
		t.Error("admin template must load the standalone ATR admin stylesheet")
	}
	if strings.Contains(string(admin), "@tabler/core") || strings.Contains(string(admin), "bootstrap.min.css") || strings.Contains(string(admin), "<style") {
		t.Error("admin template must not depend on legacy UI frameworks or inline styles")
	}
}

func TestWriteBrowserSiteContentIncludesPageTranslationsAndContactLinks(t *testing.T) {
	output := t.TempDir()
	content := siteContent{
		Pages: map[string]map[string]map[string]string{
			"help": {"en": {"heroTitle": "HELP"}, "ru": {"heroTitle": "ПОМОЩЬ"}},
		},
		ContactLinks: map[string]string{"email": "test@example.com", "steam": "https://steamcommunity.com/example"},
	}
	if err := writeBrowserSiteContent(output, content); err != nil { t.Fatal(err) }
	data, err := os.ReadFile(filepath.Join(output, "site-content.js"))
	if err != nil { t.Fatal(err) }
	for _, expected := range []string{"\"pages\"", "\"contactLinks\"", "test@example.com", "ПОМОЩЬ"} {
		if !strings.Contains(string(data), expected) { t.Errorf("generated site content missing %q", expected) }
	}
}

package main

import (
	"fmt"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

const maxStationCount = 2000

var (
	siiRowPattern   = regexp.MustCompile("^\\s*stream_data\\[(\\d+)\\]:\\s*(\"(?:\\\\.|[^\"\\\\])*\")\\s*$")
	siiCountPattern = regexp.MustCompile("^\\s*stream_data:\\s*(\\d+)\\s*$")
	countrySuffix   = regexp.MustCompile("\\s*\\[([^\\[\\]]+)\\]\\s*$")
	languagePattern = regexp.MustCompile("^[A-Z]{2}$")
)

func normalizeGenres(value string) (string, error) {
	seen := map[string]struct{}{}
	genres := make([]string, 0)
	for _, raw := range strings.Split(value, ",") {
		genre := strings.TrimSpace(raw)
		if genre == "" { continue }
		key := strings.ToLower(genre)
		if _, exists := seen[key]; exists { continue }
		seen[key] = struct{}{}
		genres = append(genres, genre)
	}
	if len(genres) == 0 { return "", fmt.Errorf("genre is required") }
	return strings.Join(genres, ", "), nil
}

func canonicalStreamURL(raw string) (string, bool, error) {
	if len(raw) > 2048 { return "", false, fmt.Errorf("invalid HTTP(S) stream URL: URL exceeds 2048 characters") }
	parsed, err := url.ParseRequestURI(raw)
	if err != nil { return "", false, fmt.Errorf("invalid HTTP(S) stream URL") }
	parsed.Scheme = strings.ToLower(parsed.Scheme)
	if parsed.Scheme != "http" && parsed.Scheme != "https" { return "", false, fmt.Errorf("invalid HTTP(S) stream URL: only HTTP(S) is allowed") }
	if parsed.Hostname() == "" || parsed.User != nil { return "", false, fmt.Errorf("invalid HTTP(S) stream URL: host is required and credentials are forbidden") }
	parsed.Host = strings.ToLower(parsed.Host)
	if parsed.Scheme == "http" && parsed.Port() == "80" { parsed.Host = strings.TrimSuffix(parsed.Host, ":80") }
	if parsed.Scheme == "https" && parsed.Port() == "443" { parsed.Host = strings.TrimSuffix(parsed.Host, ":443") }
	parsed.Fragment = ""
	return parsed.String(), parsed.Scheme == "http", nil
}

func normalizeStations(input []station) ([]station, []string, error) {
	if len(input) == 0 { return nil, nil, fmt.Errorf("catalog contains no stations") }
	if len(input) > maxStationCount { return nil, nil, fmt.Errorf("catalog exceeds the %d-station limit", maxStationCount) }
	stations := make([]station, len(input))
	errors := make([]string, 0)
	warnings := make([]string, 0)
	ids := map[int]struct{}{}
	urls := map[string]int{}
	names := map[string]int{}

	for i, item := range input {
		label := fmt.Sprintf("station #%d", i+1)
		item.URL = strings.TrimSpace(item.URL)
		item.Name = strings.TrimSpace(item.Name)
		item.DisplayName = strings.TrimSpace(item.DisplayName)
		item.Genre = strings.TrimSpace(item.Genre)
		item.Language = strings.ToUpper(strings.TrimSpace(item.Language))
		item.Bitrate = strings.TrimSpace(item.Bitrate)
		item.Country = strings.TrimSpace(item.Country)

		if item.ID < 0 { errors = append(errors, fmt.Sprintf("%s: ID must be zero or greater", label)) }
		if _, exists := ids[item.ID]; exists { errors = append(errors, fmt.Sprintf("%s: duplicate station id %d", label, item.ID)) }
		ids[item.ID] = struct{}{}

		if item.Name == "" || len(item.Name) > 200 { errors = append(errors, fmt.Sprintf("%s: name is required and must be at most 200 characters", label)) }
		if strings.ContainsAny(item.Name, "|\r\n") { errors = append(errors, fmt.Sprintf("%s: name contains a forbidden separator or line break", label)) }
		if item.DisplayName == "" { item.DisplayName = strings.TrimSpace(countrySuffix.ReplaceAllString(item.Name, "")) }
		if item.DisplayName == "" || len(item.DisplayName) > 180 || strings.ContainsAny(item.DisplayName, "|\r\n") {
			errors = append(errors, fmt.Sprintf("%s: display name is required, at most 180 characters, and cannot contain separators or line breaks", label))
		}
		normalizedGenre, genreErr := normalizeGenres(item.Genre)
		if genreErr != nil || len(normalizedGenre) > 200 || strings.ContainsAny(normalizedGenre, "|\r\n") {
			errors = append(errors, fmt.Sprintf("%s: genre is required, at most 200 characters, and cannot contain separators or line breaks", label))
		} else { item.Genre = normalizedGenre }
		if !languagePattern.MatchString(item.Language) { errors = append(errors, fmt.Sprintf("%s: language must be a two-letter code (for example EN)", label)) }
		bitrate, bitrateErr := strconv.Atoi(item.Bitrate)
		if bitrateErr != nil || bitrate < 1 || bitrate > 9999 { errors = append(errors, fmt.Sprintf("%s: bitrate must be an integer from 1 to 9999", label)) } else { item.Bitrate = strconv.Itoa(bitrate) }

		if item.Country == "" {
			if match := countrySuffix.FindStringSubmatch(item.Name); len(match) == 2 { item.Country = strings.TrimSpace(match[1]) }
		}
		if len(item.Country) > 80 || strings.ContainsAny(item.Country, "|\r\n") { errors = append(errors, fmt.Sprintf("%s: country must be at most 80 characters and cannot contain separators or line breaks", label)) }
		if item.Country == "" { warnings = append(warnings, fmt.Sprintf("%s (%s): country is not specified", label, item.Name)) }

		if item.URL == "" {
			errors = append(errors, fmt.Sprintf("%s: stream URL is required", label))
		} else if key, isHTTP, err := canonicalStreamURL(item.URL); err != nil {
			errors = append(errors, fmt.Sprintf("%s: %v", label, err))
		} else {
			if previous, exists := urls[key]; exists { errors = append(errors, fmt.Sprintf("%s: duplicate stream URL (also used by station #%d)", label, previous+1)) }
			urls[key] = i
			if isHTTP { warnings = append(warnings, fmt.Sprintf("%s (%s): stream uses HTTP instead of HTTPS", label, item.Name)) }
		}
		nameKey := strings.ToLower(item.Name)
		if previous, exists := names[nameKey]; exists { warnings = append(warnings, fmt.Sprintf("%s: station name duplicates station #%d", label, previous+1)) } else if nameKey != "" { names[nameKey] = i }
		stations[i] = item
	}
	if len(errors) > 0 { return nil, warnings, fmt.Errorf("%s", strings.Join(errors, "\n - ")) }
	return stations, warnings, nil
}

func parseSIIStations(source string) ([]station, []string, error) {
	if len(source) == 0 || len(source) > 2_000_000 { return nil, nil, fmt.Errorf("file is empty or exceeds 2 MB") }
	lines := strings.Split(strings.ReplaceAll(source, "\r\n", "\n"), "\n")
	countLine, declaredCount := -1, -1
	rows := map[int][]string{}
	errors := make([]string, 0)
	for lineNumber, line := range lines {
		if match := siiCountPattern.FindStringSubmatch(line); match != nil {
			if countLine >= 0 { errors = append(errors, "multiple stream_data count declarations found"); continue }
			countLine = lineNumber
			declaredCount, _ = strconv.Atoi(match[1])
			continue
		}
		if !strings.HasPrefix(strings.TrimSpace(line), "stream_data[") { continue }
		match := siiRowPattern.FindStringSubmatch(line)
		if match == nil { errors = append(errors, fmt.Sprintf("line %d: malformed stream_data record", lineNumber+1)); continue }
		index, _ := strconv.Atoi(match[1])
		if _, exists := rows[index]; exists { errors = append(errors, fmt.Sprintf("duplicate stream_data index %d", index)); continue }
		value, err := strconv.Unquote(match[2])
		if err != nil { errors = append(errors, fmt.Sprintf("line %d: invalid quoted stream_data value", lineNumber+1)); continue }
		parts := strings.Split(value, "|")
		if len(parts) != 6 { errors = append(errors, fmt.Sprintf("stream_data[%d] must contain exactly six pipe-separated fields", index)); continue }
		rows[index] = parts
	}
	if countLine < 0 { errors = append(errors, "stream_data: N declaration is missing") }
	if len(rows) == 0 { errors = append(errors, "no stream_data records found") }
	if len(rows) > maxStationCount { errors = append(errors, fmt.Sprintf("catalog exceeds the %d-station limit", maxStationCount)) }
	if len(errors) > 0 { return nil, nil, fmt.Errorf("%s", strings.Join(errors, "\n - ")) }

	indices := make([]int, 0, len(rows))
	for index := range rows { indices = append(indices, index) }
	sort.Ints(indices)
	for expected, actual := range indices {
		if expected != actual { errors = append(errors, fmt.Sprintf("stream_data indices must be sequential from 0; expected %d, found %d", expected, actual)); break }
	}
	if len(errors) > 0 { return nil, nil, fmt.Errorf("%s", strings.Join(errors, "\n - ")) }
	if declaredCount != len(rows) { return nil, nil, fmt.Errorf("stream_data count is %d but %d records were found", declaredCount, len(rows)) }

	warnings := make([]string, 0)
	input := make([]station, 0, len(indices))
	for i, index := range indices {
		parts := rows[index]
		flag := strings.TrimSpace(parts[5])
		flagNumber, err := strconv.Atoi(flag)
		if err != nil || flagNumber < 0 || flagNumber > 9999 { errors = append(errors, fmt.Sprintf("station #%d: flag must be an integer from 0 to 9999", i+1)) }
		name := strings.TrimSpace(parts[1])
		country := ""
		if match := countrySuffix.FindStringSubmatch(name); len(match) == 2 { country = strings.TrimSpace(match[1]) }
		input = append(input, station{
			ID: i, URL: parts[0], Name: name,
			DisplayName: strings.TrimSpace(countrySuffix.ReplaceAllString(name, "")),
			Genre: parts[2], Language: parts[3], Bitrate: parts[4], Country: country,
		})
	}
	if len(errors) > 0 { return nil, warnings, fmt.Errorf("%s", strings.Join(errors, "\n - ")) }
	normalized, stationWarnings, err := normalizeStations(input)
	warnings = append(warnings, stationWarnings...)
	if err != nil { return nil, warnings, err }
	return normalized, warnings, nil
}

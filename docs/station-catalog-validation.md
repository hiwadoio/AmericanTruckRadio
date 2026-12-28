# Station catalog validation

The catalog is stored in `live_streams.sii`. The admin API derives `stations.json` from the same records; the Go site builder parses both files and refuses to publish if they disagree.

## Blocking validation rules

- 1–2,000 stations; unique, non-negative station IDs and sequential SII record indexes starting at zero.
- Exactly six SII fields per record: stream URL, station name, genres, language, bitrate, and flag.
- HTTP or HTTPS stream URL with a hostname; no embedded credentials; maximum 2,048 characters; no duplicate normalized stream URLs.
- Required station name (maximum 200 characters), display name (maximum 180), at least one genre (maximum 200), two-letter language code, bitrate 1–9,999 kbps, and numeric flag 0–9,999.
- Genre names are trimmed and duplicate values are removed case-insensitively. Language is uppercased; numeric values are canonicalized.
- The SII declared station count must match the actual number of records for publication. The admin validator repairs a stale count during normalization.

## Warnings (do not block saving)

- Missing country suffix such as `[USA]` in the station name. The station remains available but has no country filter value.
- HTTP stream URL instead of HTTPS.
- Duplicate station names.
- Fields that will be normalized.

The admin panel's **CHECK CATALOG** action displays errors and warnings before saving. The server repeats the blocking checks during every save; the Go build independently checks SII and confirms that its normalized records exactly match `stations.json`.

Remote stream availability is not probed during validation: broadcasters can be temporarily offline, and build success must not depend on external radio servers.

# American Truck Radio

**146 Internet Radio Stations for American Truck Simulator**

Bring more variety to your journeys across the roads of American Truck Simulator!

American Truck Radio is a collection of 146 internet radio stations from the United States, Germany, the United Kingdom, Canada and Mexico.

## Features

- **146 internet radio stations**
- Stations from 5 countries
- Rock, classic rock, alternative rock and metal
- Country, Americana, bluegrass and blues
- Jazz, classical music, soul and R&B
- Pop, electronic music and hip-hop
- Retro hits from the 70s, 80s, 90s and 2000s
- News, talk radio and public broadcasting

## Important Information

- An internet connection is required to listen to radio streams.
- Radio streams are provided by third-party broadcasters.
- Station availability, stream URLs and bitrates may change without notice.
- Some stations may be temporarily unavailable.

---

# American Truck Radio

**146 интернет-радиостанций для American Truck Simulator**

Добавьте разнообразие в свои поездки по дорогам American Truck Simulator!

American Truck Radio — это подборка из 146 интернет-радиостанций из США, Германии, Великобритании, Канады и Мексики.

## Возможности

- **146 интернет-радиостанций**
- Радиостанции из 5 стран
- Рок, классический рок, альтернативная музыка и метал
- Кантри, американа, блюграсс и блюз
- Джаз, классическая музыка, соул и R&B
- Поп-музыка, электроника и хип-хоп
- Ретро-хиты 70-х, 80-х, 90-х и 2000-х годов
- Новости, разговорные передачи и общественное радио

## Важная информация

- Для прослушивания радиостанций требуется подключение к интернету.
- Радиопотоки предоставляются сторонними вещателями.
- Доступность станций, адреса потоков и битрейт могут изменяться без предварительного уведомления.
- Некоторые станции могут быть временно недоступны.


## Development

Requirements: Go 1.23, Node.js and Deno 2.

```sh
go test ./...
go vet ./...
node --check app.js
node --check issue-form.js
node --check site-runtime.js
node --check web/admin/admin.js
node scripts/check-translations.mjs
deno check --no-lock supabase/functions/admin-api/index.ts
deno check --no-lock supabase/functions/contact-message/index.ts
deno check --no-lock supabase/functions/submit-station-report/index.ts
go run ./cmd/sitegen --source . --output dist
```

Go sources are formatted with gofmt before the static build and test suite. Canonical sources are `live_streams.sii`, `stations.json` and `site-content.json`. The Go builder validates them and generates the static routes, `station-catalog.json` and `site-content.js` in `dist/`. Do not edit generated output directly. The pinned Deno dependencies are recorded in `deno.lock` and checked in CI with `--frozen`.

See [the architecture guide](docs/architecture.md) and [Supabase backend notes](supabase/README.md).

## Разработка

Требуются Go 1.23, Node.js и Deno 2. Проверки и сборка выполняются командами выше. Исходные данные радиостанций и сайта хранятся в `live_streams.sii`, `stations.json` и `site-content.json`; каталог станций, HTML-страницы и браузерный `site-content.js` генерируются Go-сборщиком.

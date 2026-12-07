# opentrackplan-visualizer

[English version](README.en.md)

[![Latest release](https://img.shields.io/github/v/release/Sigumo/opentrackplan-visualizer)](https://github.com/Sigumo/opentrackplan-visualizer/releases/latest)
[![Built with DeepSeek-V4](https://img.shields.io/badge/built%20with-DeepSeek--V4-4D6BFE)](https://www.deepseek.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Генерирует автономный статический HTML-сайт из tracking plan
[OpenTrackPlan](https://opentp.dev/docs/spec/). Аналитики, разработчики и QA могут просматривать
события, payload по таргетам и версиям, таксономию, поля каталога, словари, таргеты, проверки и
проблемы валидации — офлайн, из одной страницы `file://`.

```bash
opentrackplan-visualizer ./tracking-plan --out ./site
open ./site/index.html
```

Сайт встраивает модель плана, отчёт валидации, viewer и стили в один `index.html`. Нет
runtime-сервера, CDN и сетевых запросов. Интерфейс доступен на **английском и русском**;
переключатель языка находится в шапке.

> Проект создан при участии **DeepSeek-V4** (ИИ). Проектом руководит человек: ключевые
> архитектурные решения принимал мейнтейнер, ИИ помогал с исследованием, дизайном, документацией
> и реализацией.

## Требования

- **opentp ≥ 0.7.4**, распространяется как бинарник, а не npm-пакет; см.
  [документацию CLI](https://opentp.dev/docs/cli/). Визуализатор ищет `opentp` в `PATH`, затем
  пробует `npx --no-install opentp` (`--no-install` сохраняет работу офлайн). Укажите
  `--opentp <path>`, чтобы использовать конкретный бинарник.
- **git**, нужен только для `--compare <branch>` (с 0.3.0): каталог плана должен находиться в
  git-репозитории, а `git` — быть доступен в `PATH`; иначе команда завершится ошибкой.

| opentp | OpenTrackPlan | Режим |
| --- | --- | --- |
| 0.10+ | 2026-09 | полный экспорт (`catalog`, `targets`, `checks`, `effectivePayload`) |
| 0.7.4–0.9.x | 2026-01 | сокращённый legacy-экспорт (`opentp`, `info`, `events`, `dictionaries`) |

Версия плана должна соответствовать opentp: 0.10 отказывается от планов 2026-01 (и предлагает
`opentp migrate`), а 0.7.4–0.9.x — от планов 2026-09.

```bash
# legacy-план 2026-01
opentrackplan-visualizer ./legacy-plan --opentp /path/to/opentp-0.7.4 --out ./legacy-site
```

### Сравнение двух веток (с 0.3.0)

`--compare <branch>` рисует **файловый diff** файлов плана: `git diff <branch>...HEAD`
(three-dot, от merge-base к `HEAD`) в пределах каталога плана. Показываются ровно изменённые
файлы (added/modified/deleted/renamed) и их буквальные diff'ы — то же, что видно в PR, при этом
дрейф в `<branch>` исключён. Незакоммиченные изменения рабочего дерева игнорируются. Текущий план
(`HEAD`) по-прежнему визуализируется обычным образом; представление **Diff** показывает изменения
файлов.

```bash
opentrackplan-visualizer ./tracking-plan --compare main --out ./diff-site
open ./diff-site/index.html          # по умолчанию открывается #/diff
```

`git` обязателен; каталог плана должен находиться внутри git-репозитория, а ветка `<branch>` —
существовать. Команда завершается с кодом `2`, если git недоступен или план не в репозитории, и с
кодом `1`, если ветка отсутствует или у неё нет общего merge-base с HEAD. В обоих случаях сайт не
записывается. Файловый diff берётся из `git diff`; `opentp` вызывается только для текущего плана
`HEAD` (baseline-модель не генерируется). `--strict` проверяет ошибки валидации текущего плана
`HEAD`.

Сгенерированный сайт по умолчанию открывает **Diff**: список изменённых файлов плана, для каждого —
unified-блок в стиле git diff (удалённые строки красным с `−`, добавленные зелёным с `+`,
неизменённый контекст без окраски) и переключатель side-by-side. Остальные представления
показывают текущий план `HEAD` как обычно. Deep-link: `#/diff`.

## Установка из бинарников

Скачайте артефакт для своей платформы из
[GitHub Releases](https://github.com/Sigumo/opentrackplan-visualizer/releases/latest). Бинарники
самодостаточны: **Node.js уже включён**, устанавливать Node.js на целевой машине не нужно.
`opentp` остаётся внешним требованием (см. выше).

| Платформа | Артефакт |
| --- | --- |
| Linux x64 | `opentrackplan-visualizer-linux-x64` |
| Linux arm64 | `opentrackplan-visualizer-linux-arm64` |
| macOS Apple Silicon | `opentrackplan-visualizer-darwin-arm64` |
| Windows x64 | `opentrackplan-visualizer-win32-x64.exe` |

К каждому релизу прилагается `SHA256SUMS.txt`. Проверьте скачанный файл перед запуском:

```bash
# Linux
sha256sum -c SHA256SUMS.txt --ignore-missing

# macOS
shasum -a 256 -c SHA256SUMS.txt --ignore-missing
```

В Windows сравните `Get-FileHash .\opentrackplan-visualizer-win32-x64.exe -Algorithm SHA256` со
строкой в `SHA256SUMS.txt`.

```bash
chmod +x opentrackplan-visualizer-linux-x64
./opentrackplan-visualizer-linux-x64 ./tracking-plan --out ./site --opentp /path/to/opentp
```

Release notes повторяют обязательное внешнее требование: **opentp ≥ 0.7.4**, причём **0.10+** —
для планов 2026-09, а **0.7.4–0.9.x** — для legacy 2026-01.

Пуш тега `v*` автоматически собирает матрицу платформ в Actions и публикует GitHub Release. Можно
запустить и вручную: **Actions → Release binaries → Run workflow**, указав существующий тег
(например, `v0.3.2`). CI собирает Linux и Windows; бинарник macOS (Apple Silicon) загружается
вручную после релиза через `./scripts/release-macos.sh <tag>`. Intel (x64) macOS не
поддерживается.

## Сборка из исходников

Для сборки нужен **Node.js ≥ 20.19** (интеграция с SEA использует `node:sea`; пользователям
бинарников Node.js не нужен).

```bash
npm ci
npm run build          # соберёт dist/viewer/viewer.js и TypeScript CLI в dist/
node dist/cli/entry.js --help

# нативный самодостаточный бинарник: dist/opentrackplan-visualizer-<os>-<arch>[.exe]
npm run build:bin

# опционально: сделать TypeScript CLI доступным как `opentrackplan-visualizer`
npm link
```

`npm test` сам собирает viewer-бандл для тестов; ему не нужны сеть или установленный `opentp`.

`npm run build:bin` использует `node --build-sea` на Node ≥ 26 и `--experimental-sea-config` +
postject на Node 20.19–24. Viewer-бандл встраивается как SEA-asset. Бинарнику по-прежнему нужен
внешний `opentp` (он намеренно не встраивается). Проверьте бинарник (включая генерацию сайта при
наличии внешнего opentp):

```bash
OPENTP_BIN=/path/to/opentp npm run smoke:bin
```

## CLI

```
opentrackplan-visualizer [options] <plan-root>

  --out <dir>       каталог вывода (default: ./out)
  --opentp <bin>    бинарник opentp (default: opentp в PATH, затем npx --no-install opentp)
  --title <str>     заголовок сайта (default: info.title из плана)
  --compare <branch>  файловый diff плана с <branch> (git diff three-dot; требуется git)
  --strict          exit 1 при ошибках валидации (для CI)
  --verbose         логировать команды подпроцессов и stderr
  -h, --help        показать справку
  -V, --version     показать версию
```

Коды выхода:

| Код | Значение |
| --- | --- |
| `0` | сайт записан; strict-ошибок нет |
| `1` | `--strict` и ошибки валидации; ветка `--compare` отсутствует или у неё нет общего merge-base с HEAD; модель плана не получена (страница «план не загружен» всё равно записывается); ошибка I/O или сборки |
| `2` | ошибка использования; отсутствует plan-root; git недоступен или plan-root не в репозитории; CLI `opentp` отсутствует или слишком старый |

## Что содержит сайт

- **Overview** — информация о плане, счётчики lifecycle, сводка валидации и явное указание
  ограничений отображения экспорта.
- **Events** — поиск по ключам, значениям таксономии и эффективным полям; фильтры по lifecycle,
  области и таргету; каждый фильтр можно сохранить ссылкой (`#/events?status=active&target=ios`).
- **Event detail** — разрешённая таксономия, `payload` как записано и `effectivePayload` по
  таргету и версии (2026-09). Текущие версии и алиасы показаны; устаревшие версии помечены. Поля
  показывают type, presence/policy, фиксированные значения/enum/словари, ограничения, проверки и
  PII. В **legacy-режиме 2026-01** raw payload отображается структурированными секциями
  (implicit или по ключам payload, включая версии), потому что в этом экспорте нет
  `effectivePayload`; страница явно это сообщает.
- **Dictionaries** — значения и обратные ссылки на экспортированные поля и события, которые их
  используют.
- **Targets** — общий слой `all`, общие поля каждого таргета и события, покрывающие каждый
  таргет.
- **Catalog** — поля `spec.events.payload.schema` с обратными ссылками на события.
- **Taxonomy** — наблюдаемые значения таксономии по полям со ссылками на события-носители.
- **Checks** — портируемые проверки из `spec.checks`, а также все check id, на которые ссылаются
  экспортированные поля (tool-defined и неизвестные id помечаются отдельно).
- **Diff** (только `--compare`) — файловый `git diff` плана: изменённые файлы
  (added/modified/deleted/renamed) и их буквальные diff'ы в виде unified-блоков git diff с
  переключателем side-by-side; открывается по умолчанию в compare-режиме.
- **Problems** — все ошибки и предупреждения `opentp validate --json`, сгруппированные по файлам,
  с severity, path, сообщением и правилом. Проблемы словарей ссылаются на словарь; проблемы
  уровня плана подсвечиваются в представлениях базовых слоёв. Legacy 0.7.4 отдаёт только ошибки;
  страница это сообщает. В compare-режиме Problems показывает только текущий план `HEAD`.
- **Plan not loaded** — если `opentp generate json` отказывается загрузить план, страница
  показывает отчёт валидации и raw stderr вместо пустого сайта.

Deep-link'и используют hash-роутер, например `#/diff`, `#/events/<key>`,
`#/dictionaries/<name>`, `#/targets/<id>`, `#/catalog/<field>`, `#/taxonomy/<field>`,
`#/checks/<id>` и `#/problems`.

## Язык интерфейса

В сгенерированном сайте есть переключатель **English / Русский** в шапке. Переводится только
интерфейс; данные плана (названия, описания, имена и значения полей, сообщения диагностики)
всегда показываются как есть. Начальный язык определяется языком браузера, выбор сохраняется в
`localStorage`, а переключение перерисовывает текущее deep-link-представление без изменения URL.

## Контракт данных (и проверенные ограничения)

Визуализатор следует ADR-004: модель берётся только из `opentp generate json`; диагностика —
только из `opentp validate --json`. Он **не** парсит `opentp.yaml`, файлы событий или словари и не
перереализует merge- или validation-семантику.

opentp **0.10** экспортирует для каждого события:

```json
{ "key": "...", "taxonomy": {}, "lifecycle": {}, "payload": {}, "effectivePayload": {} }
```

opentp **0.7.4–0.9.x** (2026-01) экспортирует только:

```json
{ "opentp": "2026-01", "info": {}, "events": [{ "key": "...", "taxonomy": {}, "lifecycle": {}, "payload": {} }], "dictionaries": {} }
```

Ни один из экспортов не содержит путей файлов событий, `aliases`, `ignore`, *определений* полей
таксономии или selector-групп таргетов. В экспорте 2026-01 также нет `catalog`, `targets`,
`checks` и `effectivePayload`, а в отчёте валидации нет ключа `warnings`. Визуализатор их не
выдумывает:

- алиасы, ignore-записи и путь события отображаются, если будущий экспорт их предоставит
  (смоделированы как optional-поля и покрыты тестами);
- **Taxonomy** показывает наблюдаемые значения, а не title/type/constraints;
- **Targets** перечисляет id, наблюдаемые в `effectivePayload`, плюс настройки `spec.targets`;
  selector-группы недоступны. В legacy-режиме представления Targets и Catalog объясняют, что
  эти секции не экспортируются;
- **Dictionaries** и **Checks** в legacy-режиме используют только ссылки из raw event-layer
  (`dict`, `items.dict`, `x-opentp.checks`); каталога/common-полей, которые могли бы дать ссылки,
  нет;
- **Problems** помечены файлом. Проблемы событий связываются deep-link'ом только если label
  диагностики совпадает с ключом события или экспортированным путём события; иначе показывается
  label файла, а проблема считается «unmapped». Метки словарей (`dictionaries/<file>`)
  сопоставляются со словарями.

Эти ограничения также указаны внутри сгенерированного сайта в **Overview → Data source and display
limits** и зафиксированы в `architecture.md`.

## Как это работает

```
plan-root
  ├─ 1. resolve opentp (--opentp → PATH → npx --no-install, версия >= 0.7.4)
  ├─ 2. opentp validate --json      → diagnostics (warnings необязательны для legacy)
  ├─ 3. opentp generate json        → model (2026-09 полная или 2026-01 сокращённая)
  ├─ 4. детерминированные индексы   → cross-links полей/словарей/таргетов/lifecycle/проверок
  └─ 5. render index.html           → inline data + inline viewer + inline styles
```

Оба подпроцесса раздельно захватывают stdout и stderr, передают `--root`, имеют таймаут и никогда
не запускаются через shell. `generate json` пишет во временный файл через `--output`, и
визуализатор читает уже завершённый файл; это предотвращает обрезание большого JSON в pipe в
старых версиях opentp (0.7.4 обрезает на 65 536 байтах при выводе в pipe). Рендерер
детерминирован: одна и та же модель даёт байт-в-байт одинаковый HTML без временных меток.

## Разработка

```bash
npm test        # unit, contract, snapshot, CLI e2e и DOM-тесты viewer
npm run build   # viewer-бандл через esbuild, CLI через tsc
npm run lint    # строгая проверка типов src и tests
```

- Unit- и contract-тесты работают на закоммиченных golden-фикстурах:
  `test/fixtures/model.json` и `test/fixtures/diagnostics.json` — реальный вывод `opentp 0.10.0`
  для `test/fixtures/plan`. Legacy-пара `test/fixtures/legacy/{model,diagnostics}.json` — реальный
  вывод `opentp 0.7.4` для `test/fixtures/legacy/plan`. Информация о происхождении и уведомления
  Apache-2.0 находятся в каталогах фикстур.
- Snapshot-тесты фиксируют сгенерированный `index.html` и ключевые фрагменты представлений.
- DOM-интеграционный тест (`happy-dom`, только dev) исполняет реальный viewer-бандл на реальном
  сгенерированном HTML, проходит все представления и проверяет фильтр событий.
- Интеграционные тесты с реальным CLI пропускаются, если нет соответствующего бинарника:

  ```bash
  OPENTP_BIN=/path/to/opentp-0.10 npm test          # современная фикстура 2026-09
  OPENTP_LEGACY_BIN=/path/to/opentp-0.7.4 npm test  # legacy-фикстура 2026-01
  ```

  Они сравнивают реальный вывод `generate`/`validate` с golden-фикстурами и проверяют путь
  «план не загружен» на намеренно сломанном плане.

## Структура проекта

```
src/cli/       парсинг аргументов и оркестрация пайплайна
src/opentp/    обёртка подпроцессов, парсинг результатов generate/validate
src/model/     типы контракта, runtime-парсеры (2026-09 + legacy 2026-01), raw payload view,
               индексы, сериализуемые данные сайта
src/render/    генератор index.html, inline CSS, загрузчик viewer-бандла (SEA asset)
src/viewer/    vanilla TypeScript viewer (hash-роутер, представления, форматирование)
scripts/       сборка viewer/CLI/бинарника и smoke-тест бинарника
test/          unit, e2e, snapshot, integration, фикстуры
.github/       release workflow и статические release notes
```

Без фреймворков, клиентских runtime-зависимостей, внешних шрифтов и ассетов.

# architecture.md — OpenTrackPlan Visualizer

> Зафиксированные архитектурные решения проекта. Этот документ — источник истины для ИИ-агентов, реализующих инструмент. Изменение решения = правка этого файла (ADR) + обновление тестов.

## 1. Назначение

Утилита-визуализатор документации по стандарту **OpenTrackPlan**. Принимает на вход **tracking plan** (каталог с `opentp.yaml`, `events/`, `dictionaries/`) и генерирует **автономный статический HTML-сайт**, по которому аналитики, разработчики и QA навигируют по событиям, таксономии, полям, словарям и связям между ними, а также видят ошибки/предупреждения валидации.

## 2. Зафиксированные решения (ADR)

### ADR-001. Объект визуализации
- **Решение**: визуализируем конкретный tracking plan (opentp.yaml + events/ + dictionaries/), а не саму спецификацию стандарта.
- **Следствие**: вход — каталог плана; модель данных — экспорт конкретного плана.

### ADR-002. Форма продукта
- **Решение**: CLI, генерирующий автономный статический HTML-сайт (без рантайм-сервера).
- **Следствие**: один выходной каталог, открываемый по `file://` или деплоимый как угодно.

### ADR-003. Технологический стек
- **Решение**: TypeScript + Node.js. Клиентский вьюер — vanilla TypeScript (без фреймворка), собирается esbuild в один JS; итог — самодостаточный `index.html` с инлайн-данными и инлайн-стилями.
- **Следствие**: минимум зависимостей, детерминированная сборка, просто тестировать. Никаких внешних CDN.

### ADR-004. Источник данных
- **Решение**: модель плана берём из `opentp generate json`; диагностику — из `opentp validate --json`. Сами файлы плана **не** парсим и merge-семантику **не** перереализовываем.
- **Следствие**: требуется бинарник `opentp` версии **≥ 0.7.4** (binary release). 0.7.4–0.9.x читают OpenTrackPlan 2026-01, 0.10+ читают 2026-09. Меньше кода и риска расхождения с эталоном; зависимость от внешнего CLI фиксируем минимальной версией и обходим graceful-фолбэком (см. §4). Fallback `npx --no-install opentp` используется только если подходящий CLI уже есть в окружении; сеть не используется. Устаревший npm-пакет `opentp` (0.5.0) не подходит и отклоняется проверкой версии.

### ADR-005. Версии формата
- **Решение**: поддержка OpenTrackPlan **2026-09** (opentp 0.10+) и **2026-01** (opentp 0.7.4–0.9.x). Формат определяется по полю `opentp` в `generate json`; иная версия → понятное сообщение.
- **Следствие**: у 2026-01 сокращённый экспорт; см. ADR-007/ADR-008. 0.10 на 2026-01 плане указывает на `opentp migrate`; 0.7.4–0.9.x не читают 2026-09.

### ADR-006. Валидация
- **Решение**: показываем ошибки/предупреждения валидации в отдельном представлении (Problems) и подсвечиваем их на затронутых сущностях.
- **Следствие**: отдельный вызов `opentp validate --json`; наличие ошибок валидации **не блокирует** рендер (план визуализируем, если он загрузился).

### ADR-007. Недостающие в экспорте данные не восстанавливаются
- **Решение**: отображаем только то, что реально содержит `opentp generate json`. Если данных нет в экспорте, не парсим файлы плана и не применяем эвристики, а явно обозначаем ограничение в UI/README.
- **Проверено на opentp 0.10.0**: событие экспортируется как `key`, `taxonomy`, `lifecycle?`, `payload`, `effectivePayload`. В экспорте **нет** пути файла события, `aliases`, `ignore`, определений полей таксономии и selector-групп targets.
- **Следствия**:
  - Event detail показывает `aliases`/`ignore`/`path`, только если будущий экспорт их добавит (необязательные поля контракта); на 0.10 их нет.
  - Taxonomy — наблюдаемые значения полей таксономии по событиям, а не определения из `opentp.yaml`.
  - Targets — id, наблюдаемые в `effectivePayload`, плюс настройки `spec.targets`; selector-группы недоступны.
  - Problems сгруппированы по файлам. Ссылка на событие строится, только если label диагностики совпал с `key` события или с экспортированным `path`; иначе показывается файл и счётчик «unmapped problems». Словарные label'ы (`dictionaries/<file>`) отображаются на словари, проблемы `opentp.yaml`/`opentp.cli.yaml` подсвечиваются на base-layer вью.
- **Причина**: ADR-004 запрещает извлекать модель из YAML, а формат `generate json` 0.10 не содержит этих данных.

### ADR-008. Legacy 2026-01: raw payload без merge
- **Решение**: для opentp 0.7.4–0.9.x/2026-01 читаем сокращённый экспорт (`opentp`, `info`, `events[]`, `dictionaries`) и отображаем `payload` **как записано**: структурированные секции (implicit `schema`/`current` или ключи payload), версии и поля event-layer. `effectivePayload`, catalog, targets, checks, selector-группы и определения таксономии в этом экспорте отсутствуют.
- **Следствие**: Event detail в legacy-режиме показывает предупреждение и raw payload; Effective payload недоступен. Catalog/Targets views показывают пояснение, Checks/Dictionaries используют только ссылки из raw event-layer (`dict`, `items.dict`, `x-opentp.checks`), Taxonomy — наблюдаемые значения. Валидация 0.7.4 отдаёт только errors (без warnings). Merge-семантику 2026-01 **не** реализуем.

### ADR-009. Дистрибуция (бинарники и GitHub Releases)
- **Решение**: распространяем CLI как самодостаточные бинарники (без Node.js у пользователя). Сборка: esbuild-бандл в один файл → **Node.js Single Executable Application (SEA)** — официальный механизм Node. Бинарники собираются нативной матрицей GitHub Actions (по ОС/архитектуре) и прикрепляются к GitHub Release.
- **Альтернативы**: `@yao-pkg/pkg` (поддерживаемый форк, запасной вариант), `bun build --compile` (если готовы перейти на Bun); `vercel/pkg` отклонён (архивирован); `deno compile`/`nexe` — вне рассмотрения.
- **Следствие**: бинарник содержит только наш инструмент. `opentp` (≥ 0.7.4; 0.10+ для 2026-09) остаётся **внешней** зависимостью рантайма (через `--opentp`/PATH/`npx --no-install`) — указываем как обязательное требование в Release-notes. Рантайм-ассеты не используются: viewer JS встраивается в SEA как asset (`viewer.js`), CSS инлайнится в index.html; бинарник не читает ассеты из ФС. Бинарники платформозависимы и крупные (~80–160 МБ, полная копия рантайма) — осознанная цена за «работает без Node.js».

## 3. Контракты данных (что потребляем)

### 3.1. `opentp generate json` — модель плана
Top-level ключи 2026-09 (в этом порядке): `opentp`, `info`, `catalog`, `targets`, `checks`, `events`, `dictionaries`.

Top-level ключи 2026-01/opentp 0.7.4–0.9.x: `opentp`, `info`, `events`, `dictionaries` (без `catalog`/`targets`/`checks`).

| Ключ | Содержимое |
| --- | --- |
| `opentp`, `info` | Из `opentp.yaml` |
| `catalog` | Каталог полей `spec.events.payload.schema` |
| `targets` | `spec.targets`: общие поля `all` и каждого target |
| `checks` | `spec.checks`: портативные проверки |
| `events[]` | События: `key`, `taxonomy` (резолвнутая: значения из пути + `event.taxonomy` + фрагменты), `lifecycle?`, `payload` (как записано), `effectivePayload` (только 2026-09). 2026-09 сортирует по пути файла; порядок 2026-01 сохраняем как в экспорте |
| `dictionaries` | Словари по имени (сортированы) с их `values` |

`effectivePayload` — эффективная схема события по каждому покрытому target (в порядке `spec.events.payload.targets.all`):

- unversioned: `{ fields }`;
- versioned: `{ fields, current, aliases, versions: { <version>: { fields, deprecated? } } }`.

`fields` — уже смерженные определения полей (type/enum/value/dict/required/policy/pii/name/example/checks/constraints).

> **Проверено на opentp 0.10.0.** Экспорт события содержит только `key`, `taxonomy`, `lifecycle?`, `payload`, `effectivePayload`. Путь файла события, `aliases`, `ignore`, определения таксономии и selector-группы targets в экспорт не входят; см. ADR-007. Необязательные поля `path`/`aliases`/`ignore` в типах визуализатора — задел на будущий экспорт, а не попытка их вычислить.

> **Проверено на opentp 0.7.4.** 2026-01 экспорт события содержит только `key`, `taxonomy`, `lifecycle?`, `payload`; `catalog`/`targets`/`checks`/`effectivePayload` отсутствуют. Тип `PlanModel` нормализует отсутствующие части в пустые объекты, а `SiteData.legacy` включает legacy-режим; raw payload отображается структурно, без merge (ADR-008).

### 3.2. `opentp validate --json` — диагностика
`{ success, events, errors[], warnings[] }`; элемент = `{ event, path, message, severity, rule? }`. `success=false` при наличии ошибок.

opentp 0.7.4–0.9.x отдаёт `{ success, events, errors[] }` — **без `warnings`**; нормализуем отсутствующий массив в `[]`.

Выходные коды: 0.10 — `0`/`1`/`2` как выше; 0.7.4 — `0`/`1` (ошибки загрузки конфига могут дать `1` без JSON).

### 3.3. Инварианты поведения CLI
- `generate` **не** валидирует события, но отказывается экспортировать план, который не может полностью загрузить (exit `1`, JSON отсутствует, причины в stderr).
- `validate` выдаёт отчёт даже при load-ошибках (кроме exit `2`).
- Выводы на stdout детерминированы (2026-09 сортирует события по пути файла; 2026-01 — в порядке CLI); логи идут на stderr.

## 4. Пайплайн обработки

```
plan-root
  ├─ 1. resolve бинарника opentp (--opentp → PATH → `npx --no-install opentp`, версия ≥ 0.7.4)
  ├─ 2. run `opentp validate --json`  → diagnostics (errors/warnings)
  ├─ 3. run `opentp generate json`    → model
  ├─ 4. build внутренняя модель + обратные индексы
  └─ 5. render самодостаточный index.html → out/
```

- Шаги 2 и 3 выполняются в подпроцессах с раздельным захватом stdout (JSON) и stderr (логи).
- `generate` вернул exit ≠ 0 или JSON не парсится → рендерим состояние «план не загружен»: показываем диагностику из `validate` (если есть) + stderr из `generate`.
- `validate` вернул exit `2` (не стартовал) → диагностики нет; показываем stderr и инструкцию.
- `opentp` не найден/слишком старый → понятная ошибка: нужен бинарник ≥ 0.7.4; fallback `npx --no-install`, без сети.
- Ошибки валидации не блокируют рендер: сайт генерируется всегда, когда получена модель.

## 5. Внутренняя модель и обратные индексы

Поверх экспорта строим индексы для перекрёстной навигации (детерминированно, с сортировкой):

- поле (catalog/common, а для legacy — event-layer поля из raw payload) → события, которые его используют;
- словарь → поля (таксономия/каталог/common) и события;
- target → события, покрывающие его;
- статус lifecycle → события;
- проверка (`checks`) → поля/события.

## 6. Представления (views)

Одностраничное приложение, deep-link через URL hash:

1. **Overview** — `info`, счётчики (события по lifecycle, targets, словари, поля), сводка валидации (количество ошибок/предупреждений). В legacy недоступные счётчики помечаются, а не выдаются за ноль.
2. **Events** — список с поиском и фильтрами (area, статус, target); клик → деталь. В legacy target-фильтр скрыт, вместо Targets показываются raw payload keys.
3. **Event detail** — key, lifecycle, taxonomy (включая фрагменты), `payload` (как записано) и `effectivePayload` по target/версии (2026-09); `aliases`/`ignore`/`path` — если экспорт их содержит. В legacy raw payload показывается структурно (implicit/ключи, версии), effective-секция заменена пояснением. Подсветка проблем события — при совпадении label с `key`/`path` (ADR-007/008).
4. **Dictionaries** — список словарей, значения, обратные ссылки (в legacy — по raw event-layer полям).
5. **Targets** — id, наблюдаемые в `effectivePayload`, и настройки `spec.targets`; общие поля (`all` и per-target). Selector-группы в экспорт не входят (ADR-007). В legacy targets не экспортируются — view показывает пояснение.
6. **Catalog** — каталог полей с обратными ссылками на события. В legacy каталог не экспортируется.
7. **Taxonomy** — наблюдаемые значения полей таксономии и события-носители; определения (title/type/constraints) в экспорт не входят (ADR-007).
8. **Checks** — портативные проверки (2026-09) и все check id, на которые ссылаются экспортированные поля; в legacy — `x-opentp.checks` как referenced-only.
9. **Problems** — ошибки/предупреждения, сгруппированы по файлу, с path + message + severity; ссылки на события/словари — когда label позволяет (ADR-007). 0.7.4 отдаёт только errors.

Общие требования к UI: подсветка поля → где оно определено и кем используется; бейджи lifecycle (`active`/`deprecated`/`draft`); человекочитаемое отображение типов/constraints/policy/pii; пометка `deprecated`-версий payload; состояние «план не загружен».

## 7. CLI

```
opentrackplan-visualizer [options] <plan-root>
  --out <dir>      каталог вывода (default: ./out)
  --opentp <bin>   путь к бинарнику opentp (default: opentp из PATH >= 0.7.4, затем npx --no-install opentp)
  --title <str>    заголовок сайта (default: info.title)
  --strict         exit!=0 при наличии validation errors (для CI)
  --verbose        логи подпроцессов
```

Exit codes: `0` — сайт собран; `2` — usage-ошибка / CLI не найден или слишком старый; `1` — `--strict` и есть ошибки валидации, модель плана не получена (страница «план не загружен» всё равно записана), либо ошибка записи/сборки viewer-бандла.

## 8. Структура репозитория

```
opentrackplan-visualizer/
├── architecture.md
├── AGENTS.md
├── package.json
├── tsconfig.json
├── scripts/         # build-bin.mjs: esbuild → Node SEA
├── .github/workflows/
│   └── release.yml  # матрица сборки бинарников + GitHub Release
├── src/
│   ├── cli/          # парсинг аргументов, оркестрация пайплайна
│   ├── opentp/       # обёртки над подпроцессами generate/validate
│   ├── model/        # типы экспорта + обратные индексы
│   ├── render/       # генерация index.html (инлайн данных/вьюера/стилей)
│   └── viewer/       # клиентский вьюер (vanilla TS, собирается esbuild)
├── test/
│   ├── unit/
│   ├── fixtures/     # golden 2026-09 + legacy/ (2026-01) model/diagnostics/план
│   └── snapshots/    # эталонные index.html / фрагменты
└── out/              # (git-ignored) результат сборки сайта
```

## 9. Тестирование

- Юнит: обратные индексы, трансформации модели, рендер-хелперы, обработка ошибок подпроцессов.
- Контрактные: парсинг golden `model.json`/`diagnostics.json` (сняты с реального `opentp`) в типизированную модель.
- Снапшот: эталонный `index.html`/ключевые фрагменты для fixture-плана (2026-09 и legacy 2026-01).
- DOM-интеграция (локальный `happy-dom`): исполняет реальный viewer-бандл на сгенерированном HTML, проходит hash-роуты и фильтры.
- Интеграционные (опционально, скипаются без opentp): прогнать реальный `opentp generate/validate` на fixture-плане и сравнить с golden; `OPENTP_BIN` — 2026-09, `OPENTP_LEGACY_BIN` — 2026-01.
- Тесты не требуют сеть или установленный `opentp` (работают на golden-фикстурах).

## 10. Риски и открытые вопросы

- Формат `generate json`/`validate --json` может меняться между версиями opentp → фиксируем минимальную версию, контракт-тесты, graceful-деградация.
- Зависимость от внешнего CLI: если план нельзя загрузить, показываем только диагностику (не сырой вид) — принято осознанно (ADR-004).
- Объём отображения PII/checks/aliases/`ignore` уточнить по ходу (в MVP показывать компактно).
- Решено: одностраничник с hash-роутингом; мультистраничная статика — возможное расширение.
- Legacy 2026-01 (opentp 0.7.4–0.9.x) не отдаёт `effectivePayload`/catalog/targets/checks; визуализатор показывает raw payload и явные ограничения (ADR-008). Если upstream добавит эти поля в старый экспорт, адаптер сможет их использовать без изменения контракта.

## 11. Дистрибуция и GitHub Releases

- Сборка бинарника: `npm run build:bin` (`scripts/build-bin.mjs`). `esbuild` бандлит CLI в один CJS-файл; viewer заменяется SEA-модулем, читающим встроенный asset `viewer.js`. Далее:
  - Node ≥ 26 — `node --build-sea=<config>` (встроенная инъекция);
  - Node 20.19–24 — `node --experimental-sea-config` + `postject` (с удалением/восстановлением подписи на macOS).
- Viewer не читается из ФС в SEA: `node:sea.getAsset("viewer.js")`. FS-fallback в `load-viewer.ts` остаётся только для dev/tests (`tsc`/vitest).
- Кроссплатформенно — нативная матрица (проще и надёжнее, т.к. бинарь Node платформозависим):
  - `ubuntu-latest` → linux-x64 (+ linux-arm64 отдельной job/кросс-сборкой);
  - `macos-13` → darwin-x64, `macos-latest` → darwin-arm64;
  - `windows-latest` → win32-x64 (`.exe`).
- Workflow `release.yml`: триггер на git-tag `v*` → матрица сборки (Node 24/postject) → smoke `--version`/`--help` → `upload-artifact` → отдельный release-job скачивает артефакты, считает `SHA256SUMS.txt` и создаёт GitHub Release через `gh` с `.github/release-notes.md`.
- Имя артефакта: `opentrackplan-visualizer-<os>-<arch>[.exe]`; рядом `SHA256SUMS.txt`.
- Release-notes обязательно указывают: `opentp ≥ 0.7.4` (0.10+ для 2026-09) — внешнее требование; бинарник самодостаточен по Node.js. Источник заметок — `.github/release-notes.md`.
- Локальная проверка: `npm run build:bin`, затем `OPENTP_BIN=/path/to/opentp npm run smoke:bin`; для проверки независимости от Node запускать артефакт из каталога без `dist/` и с `PATH=/usr/bin:/bin`.
- Если размер станет проблемой — отдельной задачей исследовать лёгкие упаковщики (напр. Thinpack.js), но не в MVP.

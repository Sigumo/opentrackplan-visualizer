# todo.md — Бэклог реализации opentrackplan-visualizer

> Декомпозиция работ по реализации CLI-утилиты-визуализатора документации OpenTrackPlan.
> Основа: `architecture.md` (ADR и контракты данных) и `AGENTS.md` (правила). Оба документа обязательны к прочтению перед любой задачей.

## Легенда
- Задачи идут сверху вниз, в порядке реализации. Зависимости указаны в скобках.
- «ДоД» = Definition of Done (критерии готовности). Плюс всегда действует `AGENTS.md` §9.
- Golden-фикстуры (`model.json`, `diagnostics.json`) — эталонные JSON, снятые с реального `opentp`; тесты на них работают без установленного CLI.

## M0. Каркас проекта

- [x] **T-01. Инициализация проекта** — `package.json` (Node ≥ 20, TypeScript, esbuild, vitest), `tsconfig.json`, структура каталогов `src/{cli,opentp,model,render,viewer}`, `test/{unit,fixtures,snapshots}`, `.gitignore` (игнор `out/` и `node_modules/`).
  - ДоД: `npm install` проходит; `npm test` и `npm run build` выполняются (изначально пустые) и завершаются с кодом 0.
- [x] **T-02. npm-скрипты** — `build` (esbuild для клиентского `viewer/` + `tsc` для CLI), `test` (vitest), `lint`.
  - ДоД: все три скрипта запускаются и корректно завершаются.

## M1. Слой данных (opentp + model)

- [x] **T-03. Типы контракта `generate json`** (`src/model/contract.ts`) — `opentp`, `info`, `catalog`, `targets`, `checks`, `events[]`, `dictionaries`; тип события (`key`, `taxonomy`, `lifecycle?`, `payload`, `effectivePayload`); тип `effectivePayload` (unversioned `{ fields }` / versioned `{ fields, current, aliases, versions }`).
  - ДоД: типы соответствуют `architecture.md` §3.1; контракт-тест парсит golden `model.json` без исключений.
- [x] **T-04. Типы контракта `validate --json`** (`src/model/diagnostics.ts`) — `{ success, events, errors[], warnings[] }`, элемент `{ event, path, message, severity, rule? }`.
  - ДоД: типы соответствуют `architecture.md` §3.2; контракт-тест на golden `diagnostics.json`.
- [x] **T-05. Обёртка подпроцесса opentp** (`src/opentp/run.ts`) — resolve бинарника (`--opentp` → `opentp` в PATH → `npx opentp`), запуск с `--root`, раздельный захват stdout/stderr, таймаут, результат `{ exitCode, stdout, stderr }` или структурированная ошибка.
  - ДоД: юнит-тесты на негатив (exit≠0, пустой stdout, бинарь не найден).
- [x] **T-06. Команды generate/validate** (`src/opentp/generate.ts`, `src/opentp/validate.ts`) — вызов + парсинг JSON + обработка exit-кодов (0/1/2) в типизированный результат.
  - ДоД: контракт-тесты на golden-фикстурах; отказ `generate` (exit 1) → понятный результат без JSON.
- [x] **T-07. Внутренняя модель + обратные индексы** (`src/model/index.ts`) — поле→события, словарь→поля/события, target→события, статус lifecycle→события, check→поля/события. Детерминированно (сортировка).
  - ДоД: юнит-тесты полноты и детерминированности.
- [x] **T-08. Golden-фикстуры** (`test/fixtures/plan/*` + `model.json` + `diagnostics.json`) — пример плана, покрывающий версии payload, селекторы/таргеты, словари, lifecycle, `ignore`, `checks`.
  - ДоД: фикстуры зафиксированы в репозитории и используются тестами T-03/T-04/T-06.

## M2. Рендер и вьюер

- [x] **T-09. Генератор `index.html`** (`src/render/`) — самодостаточный HTML: инлайн JSON-данные + инлайн вьюер (bundle) + инлайн-стили; без внешних CDN.
  - ДоД: сгенерированный файл открывается по `file://` и рендерит данные.
- [x] **T-10. Оболочка вьюера** (`src/viewer/`) — hash-роутер, навигация, общий layout (vanilla TS).
  - ДоД: deep-link `#/…` работают; навигация между представлениями.
- [x] **T-11. Overview** — `info`, счётчики (события по lifecycle, targets, словари, поля), сводка валидации (число ошибок/предупреждений).
- [x] **T-12. Events** — список с поиском и фильтрами (area, статус lifecycle, target).
- [x] **T-13. Event detail** — `key`, `aliases`, `lifecycle`, `taxonomy` (вкл. фрагменты), `payload` (как записано) и `effectivePayload` по target/версии, `ignore`; подсветка проблем события.
- [x] **T-14. Dictionaries** — список словарей, значения, обратные ссылки на поля/события.
- [x] **T-15. Targets** — список target-ов, selector-группы, общие поля (`all` и per-target).
- [x] **T-16. Catalog** — каталог полей с обратными ссылками на события.
- [x] **T-17. Taxonomy** — определения таксономии (title/type/dict/enum/constraints/checks/template+fragments).
- [x] **T-18. Checks** — портативные проверки.
- [x] **T-19. Problems** — ошибки/предупреждения, сгруппированы по файлу, path + message + severity, ссылки на события.
- [x] **T-20. Состояние «план не загружен»** — рендер диагностики из `validate` + stderr из `generate`, когда модель недоступна.
  - ДоД для T-11…T-20: представление реализовано, есть данные, корректно рендерится на fixture-плане; проблемы валидации подсвечены.

## M3. CLI

- [x] **T-21. Парсинг аргументов и оркестрация** (`src/cli/`) — `--out`, `--opentp`, `--title`, `--strict`, `--verbose`; пайплайн §4 architecture.md; exit-коды 0/1/2.
  - ДоД: e2e-тест на fixture-плане (golden-путь без реального opentp; интеграционный — при наличии CLI).

## M4. Тесты и документация

- [x] **T-22. Снапшот-тесты** — эталонный `index.html` / ключевые фрагменты для fixture-плана.
- [x] **T-23. Интеграционные тесты** — прогон реального `opentp generate/validate` на fixture-плане, сверка с golden; скип без CLI.
- [x] **T-24. README.md** — установка, использование, примеры, требования (`opentp ≥ 0.7.4`, Node ≥ 20).

## M5. Совместимость с legacy OpenTrackPlan (opentp 0.7.4–0.9.x, 2026-01)

- [x] **T-25. Разрешение старых CLI** — принимать opentp ≥ 0.7.4; 0.7.4–0.9.x (2026-01) и 0.10+ (2026-09); понятная ошибка для слишком старых версий.
- [x] **T-26. Legacy-адаптер модели** — парсить сокращённый `generate json` без catalog/targets/checks/effectivePayload; нормализовать отсутствующие части и включить `SiteData.legacy`.
- [x] **T-27. Legacy-диагностика** — принимать `validate --json` без массива `warnings` (0.7.4 отдаёт только errors).
- [x] **T-28. Legacy UI** — структурный raw payload в Event detail (implicit/ключи/версии, x-opentp.checks, valueRequired), пояснения в Overview/Catalog/Targets/Checks/Dictionaries/Problems, raw-индексы для обратных ссылок.
- [x] **T-29. Фикстуры и тесты legacy** — реальные 0.7.4 model/diagnostics/plan, контрактные/индексные/вьюер/DOM/e2e тесты, опциональная интеграция `OPENTP_LEGACY_BIN`.
- [x] **T-30. Документация** — README, architecture.md (ADR-008) и эта заметка обновлены.

## M6. Дистрибуция бинарниками (GitHub Releases)

- [x] **T-31. SEA-совместимость рантайма** — аудит: CLI не зависит от `__dirname`/расположения исходников и не читает ассеты из ФС в рантайме (viewer JS/CSS инлайнятся в index.html); при необходимости правки.
  - ДоД: `esbuild --bundle --platform=node` собирает CLI в один файл без предупреждений о внешних модулях.
- [x] **T-32. Скрипт сборки бинарника** (`scripts/build-bin.mjs`) — esbuild-бандл → Node SEA (sea-config → blob → инъекция); артефакт `dist/opentrackplan-visualizer-<os>-<arch>[.exe]`; `--version`/`--help` работают из бинарника.
  - ДоД: собранный бинарь запускается без установленного Node.js (в чистом контейнере) и генерирует сайт на fixture-плане.
- [x] **T-33. GitHub Actions release-воркфлоу** (`.github/workflows/release.yml`) — триггер на тег `v*`, нативная матрица (linux-x64/arm64, darwin-x64/arm64, win32-x64), upload-artifact, создание Release с SHA256SUMS.
  - ДоД: пуш тега создаёт Release с бинарниками под все платформы.
- [x] **T-34. Документация** — README: секция «Установка из бинарников» (таблица платформ, проверка SHA256), обязательное требование `opentp ≥ 0.7.4`; architecture.md ADR-009.
  - ДоД: README и architecture.md актуальны; в Release-notes указано внешнее требование opentp.

## M7. Локализация интерфейса

- [x] **T-35. English/Русский переключатель** — i18n-слой, переключатель в шапке, автоопределение языка браузера, сохранение в `localStorage`, переводы всех статических строк UI, русские формы множественного числа; тесты покрытия/переключения/сохранения.

## M8. Режим сравнения `--compare <branch>` (0.3.0)

- [x] **T-36. Git-предусловия fail-closed** (`src/git/`) — определить: `git` доступен; `<plan-root>` внутри git-репозитория (`git rev-parse --show-toplevel`); `<branch>` существует (`git rev-parse --verify <branch>`). Нарушение → понятное сообщение + ненулевой exit (`2` для «нет git / не репозиторий», `1` для «ветка не найдена»); обычный сайт не генерируется, флаг не игнорируется.
  - ДоД: юнит-тесты на все три негатива.
- [x] **T-37. Материализация другой ветки** — извлечь план `<branch>` во временный каталог (`git archive <branch> <relpath> | tar -x` или `git worktree add --detach`), прогон `generate json`/`validate --json` теми же настройками `--opentp`, очистка временного каталога.
  - ДоД: интеграционный тест на fixture-репо (git init внутри теста); детерминированность.
- [x] **T-38. Структурный diff моделей** (`src/model/diff.ts`) — события (added/removed/modified по `key` + детализация полей), словари, catalog/targets/checks (2026-09), сокращённо для 2026-01 (ADR-008); детерминированный, сортировка.
  - ДоД: юнит-тесты added/removed/modified для каждой сущности.
- [x] **T-39. Diff-представление + аннотации** (`src/viewer/`) — view **Diff** (сводка, ссылки), бейджи added/removed/modified на сущностях, «+»/«−» на изменённых полях, Problems по обеим сторонам с подсветкой новых.
  - ДоД: DOM-тест на fixture-diff; deep-link на diff-представление.
- [x] **T-40. Флаг `--compare <branch>`** (`src/cli/`) — парсинг, оркестрация compare-пайплайна, exit-коды; совместим с `--out`/`--opentp`/`--title`/`--strict`/`--verbose`.
  - ДоД: e2e-тест на golden diff-фикстурах (без реального opentp).
- [x] **T-41. Фикстуры и документация** — golden diff-фикстуры (два плана-«ветки» + model/diagnostics), README (секция `--compare`, требование git), architecture.md (ADR-011), bump `package.json` → `0.3.0`.
  - ДоД: документация и версия обновлены; тесты зелёные.

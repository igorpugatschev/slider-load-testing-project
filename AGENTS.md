# AGENTS.md

## Назначение репозитория
- Набор нагрузочных тестов на k6 для API Slider AI (auth, PPTX convert, status polling, confirm-read, dashboard).
- Базовый URL API задан в `config.js` (`BASE_URL`), по умолчанию `https://dev.example.internal`.

## Что здесь является source of truth
- Приоритет у исполняемых скриптов и конфигов, а не у описательного текста: в `README.MD` и `scripts/scripts.md` местами есть устаревшие пути/имена.
- Реальные рабочие PowerShell-точки входа — нумерованные файлы в `scripts/` (например, `scripts/1-run-core-test.ps1` ... `scripts/7-run-unauthorized-test.ps1`).

## Подготовка и запуск
- В репозитории нет package manifest для Node/Python; сценарии запускаются напрямую через `k6` (и Docker для стека метрик).
- Перед тестами подними стек метрик:
  - Windows: `docker compose -f docker-compose.win.yml up -d`
  - macOS/Linux: `docker compose -f docker-compose.unix.yml up -d`
- Grafana доступна на `http://localhost:3001`, InfluxDB на `http://localhost:8086`.

## SocratiCode (Required)
- Конфиг OpenCode MCP зафиксирован в `opencode.json`; SocratiCode должен оставаться включенным в этом репозитории.
- Перед нетривиальными изменениями кода запускай индексацию SocratiCode в сессии агента (запрос: "Index this codebase") и проверяй статус ("What is the codebase index status?").
- Правило: при доступности SocratiCode вопросы по архитектуре/зависимостям сначала решай через инструменты SocratiCode (search/graph/impact); прямое чтение файлов используй только после целевого исследования через SocratiCode.
- Docker должен быть запущен: при первом старте SocratiCode поднимает локальные сервисы через Docker.

## Ключевые команды
- Основной длительный стресс-прогон: `k6 run -o influxdb=http://localhost:8086/k6 scenarios/combined_stress_test.js`
- Точечный core-сценарий: `k6 run --env PPTX_FILE=dummy scenarios/pptx_convert_core.js`
- Для локального summary любого сценария добавляй `--summary-export reports/<name>.json`.
- Windows-скрипты запускают отдельные сценарии и складывают timestamp-отчеты в `reports/`.
- В текущем процессе используем только локальные прогоны (без CI/GitHub Actions).

## Данные и предусловия
- `data/users.csv` и `data/invalid_users.csv` обязательны для сценариев (читаются через `open(...)` на init-этапе k6).
- PPTX-фикстуры ожидаются в `data/pptx_test_files/` (`small`, `dummy`, `medium`, `large`, `oversized`, `corrupted_tiny` в зависимости от сценария).
- При отсутствии пользователей/файлов сценарии падают на старте, до запуска VU.

## Поведение сценариев, важное при правках
- В `scenarios/combined_stress_test.js` VU делятся по ролям через `(vuId - 1) % 3`:
  - роль 0: невалидный логин
  - роль 1: авторизованный полный флоу
  - роль 2: неавторизованные запросы
- Критичный SLO в combined-тесте: `checks{critical:true} > 0.99`; многие проверки специально помечены `{ critical: true }`.
- В нескольких сценариях upload выполняется только на первой итерации (`__ITER === 0`), а dashboard-запросы идут и дальше; не ломай эту семантику при изменениях нагрузки.

## Известные подводные камни
- В `scripts/run-core-test.sh` есть опечатка (`mkdir - p`), поэтому лучше использовать PowerShell-скрипты или прямой `k6 run`, если этот файл не исправляется.
- В `scripts/1-run-core-test.ps1` некорректная вторая команда (`--env PPT PPTX_FILE=dummy`); если трогаешь скрипты, сначала исправь команду, и только потом полагайся на отчеты.
- `.gitignore` глобально игнорирует `*.json`, поэтому summary-отчеты в `reports/` не попадут в git без `force-add`.

## Правила сессии
- Гигиена коммитов: не коммитить артефакты, сгенерированные AI-ассистентом; коммитить только файлы, напрямую относящиеся к проекту нагрузочного тестирования.
- Язык: все общение только на русском. Отчеты и генерируемые артефакты также по возможности на русском.

## Обязательный workflow изменений
- Для нетривиальных изменений соблюдай поток: Spec -> Run -> Verify -> Triage -> Report.
- Spec: перед правками зафиксируй цель, SLO/thresholds, предусловия и план проверки.
- Run: выполни smoke и целевой прогон сценария, сохрани `summary`.
- Verify: явно проверь ключевые метрики (`checks`, `checks{critical:true}`, `http_req_failed`, p95).
- Triage: при FAIL или деградации оформи разбор причины и корректирующее действие.
- Report: оформи краткий итог с verdict и следующими шагами.
- Шаблоны отчетности: `docs/templates/load-test-report-template.md`, `docs/templates/triage-template.md`, `docs/templates/go-no-go-template.md`.

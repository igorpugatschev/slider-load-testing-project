# Quick Start: workflow для k6-нагрузочного тестирования

Этот файл показывает, как быстро применять project-local skills из `.opencode/skill/` в ежедневной работе.

## 1) Spec
Используй `k6-scenario-spec` перед нетривиальными правками.

Минимум, который нужно зафиксировать:
- цель изменения;
- SLO/thresholds;
- предусловия по данным и окружению;
- план проверки (smoke + целевой прогон + summary).

## 2) Readiness
Перед запуском проверь готовность через `k6-test-data-readiness`.

Проверь:
- `data/users.csv` и `data/invalid_users.csv`;
- нужные PPTX в `data/pptx_test_files/`;
- Docker и метрики (если нужен Influx/Grafana);
- корректность `BASE_URL` в `config.js`.

## 3) Run And Evidence
После изменений используй `k6-run-and-evidence`.

Примеры команд:

```bash
# Основной комбинированный стресс-прогон
k6 run -o influxdb=http://localhost:8086/k6 scenarios/combined_stress_test.js

# Локальный summary для выбранного сценария
k6 run --summary-export reports/core-summary.json --env PPTX_FILE=dummy scenarios/pptx_convert_core.js
```

Зафиксируй:
- `checks`;
- `checks{critical:true}` (если применяется);
- `http_req_failed`;
- p95 по релевантным запросам.

## 4) Triage
Если есть FAIL/деградация, применяй `k6-threshold-triage`.

Оформи разбор в:
- `docs/templates/triage-template.md`

## 5) Report / Go-No-Go
Финализируй результат:
- отчет: `docs/templates/load-test-report-template.md`
- релизное решение: `docs/templates/go-no-go-template.md`

## Рекомендуемый порядок на задачу
1. Spec
2. Readiness
3. Run
4. Verify
5. Triage (при необходимости)
6. Report

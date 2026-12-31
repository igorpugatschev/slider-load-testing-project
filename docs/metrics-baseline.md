# Baseline метрики для сравнения деградации

Цель: фиксировать эталонные значения и сравнивать новые прогоны не только с порогами, но и с историей.

## Как использовать
- Для каждого ключевого сценария держать последнюю валидную baseline-запись.
- При новом прогоне сравнивать отклонение (%), и фиксировать "regression / no regression".
- Обновлять baseline только после подтвержденного улучшения или осознанного изменения профиля нагрузки.

## Рекомендуемые метрики
- `checks.rate`
- `checks{critical:true}.rate` (если есть)
- `http_req_failed.rate`
- p95 по релевантным endpoint'ам
- throughput (RPS или req/s)

## Шаблон baseline-записи

```text
Сценарий: scenarios/pptx_convert_core.js
Дата baseline: YYYY-MM-DD
Профиль: vus/duration или stages

checks.rate: 0.97
checks{critical:true}.rate: 0.995
http_req_failed.rate: 0.02
p95 auth/login: 850ms
p95 dashboard: 1200ms
throughput: 45 req/s

Комментарий: baseline после фикса таймаутов polling
```

## Правила интерпретации
- Если threshold PASS, но отклонение от baseline существенное, это потенциальная деградация.
- Если threshold FAIL и есть отклонение от baseline, triage обязателен.
- Для сравнений использовать одинаковый профиль нагрузки и схожие входные данные.

# Шаблон отчета по нагрузочному тесту

## 1) Контекст
- Сценарий: 
- Цель прогона: 
- Дата/время: 
- Окружение (`BASE_URL`): 

## 2) Команды запуска
```bash
# пример
k6 run -o influxdb=http://localhost:8086/k6 scenarios/<scenario>.js
k6 run --summary-export reports/<name>.json scenarios/<scenario>.js
```

## 3) Предусловия
- Данные: `users.csv` / `invalid_users.csv` / нужные PPTX-файлы.
- Метрики: Docker + InfluxDB + Grafana (если используется).

## 4) Результаты
- Threshold verdict: PASS / FAIL
- `checks`:
- `checks{critical:true}`:
- `http_req_failed`:
- p95 (релевантные ручки):
- Throughput (кратко):

## 5) Наблюдения
- Что прошло стабильно:
- Где деградация/ошибки:

## 6) Вывод
- Решение: OK / требует доработки
- Следующие шаги:

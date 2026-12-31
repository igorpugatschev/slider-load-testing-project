# **Отдельные скрипты для каждого сценария**, чтобы их можно было запускать независимо, с правильными параметрами и сохранением отчётов

---

## 📁 Структура

`scripts/` в корне проекта:

```
load-testing-project/
├── scripts/
│   ├── run-stress-test.ps1
│   ├── run-fault-tolerance-test.ps1
│   ├── run-soak-test.ps1
│   ├── run-large-file-test.ps1
│   ├── run-rate-limit-test.ps1
│   ├── run-unauthorized-test.ps1
│   └── run-core-test.ps1
├── reports/          # общая папка отчётов
└── ...
```

---

## 📜 Общий шаблон (все скрипты используют его)

Каждый скрипт будет:

- Создавать папку отчёта с меткой времени
- Запускать **один сценарий**
- Сохранять `summary.json`
- Отправлять метрики в InfluxDB (если поддерживается)

---

## 📄 `scripts/run-core-test.ps1`

```powershell
# scripts/run-core-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/core-test_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🚀 Запуск базового теста (pptx_convert_core.js)..." -ForegroundColor Green
k6 run --env PPTX_FILE=dummy -o influxdb=http://localhost:8086/k6 scenarios/pptx_convert_core.js

# Сохраняем текстовый отчёт
k6 run --env PPT PPTX_FILE=dummy --summary-export "$reportDir/summary.json" scenarios/pptx_convert_core.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
```

---

## 📄 `scripts/run-stress-test.ps1`

```powershell
# scripts/run-stress-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/stress-test_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🚀 Запуск стресс-теста (stress_convert_staged.js)..." -ForegroundColor Yellow
k6 run --env PPTX_FILE=dummy -o influxdb=http://localhost:8086/k6 scenarios/stress_convert_staged.js

k6 run --env PPTX_FILE=dummy --summary-export "$reportDir/summary.json" scenarios/stress_convert_staged.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
```

---

## 📄 `scripts/run-fault-tolerance-test.ps1`

```powershell
# scripts/run-fault-tolerance-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/fault-tolerance_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🛡️ Запуск теста отказоустойчивости (fault_tolerance_test.js)..." -ForegroundColor Magenta
k6 run -o influxdb=http://localhost:8086/k6 scenarios/fault_tolerance_test.js

k6 run --summary-export "$reportDir/summary.json" scenarios/fault_tolerance_test.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
```

> 💡 Нет `PPTX_FILE` — файлы заданы внутри сценария.

---

## 📄 `scripts/run-soak-test.ps1`

```powershell
# scripts/run-soak-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/soak-test_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🕒 Запуск долгого теста (30 минут)..." -ForegroundColor Blue
k6 run -o influxdb=http://localhost:8086/k6 scenarios/soak_test_long_duration.js

# ⚠️ Текстовый отчёт после завершения (может занять 30+ мин)
k6 run --summary-export "$reportDir/summary.json" scenarios/soak_test_long_duration.js

Write-Host "✅ Soak-тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
```

---

## 📄 `scripts/run-large-file-test.ps1`

```powershell
# scripts/run-large-file-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/large-file-test_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "📦 Запуск теста больших файлов (large_file_test.js)..." -ForegroundColor DarkCyan
k6 run -o influxdb=http://localhost:8086/k6 scenarios/large_file_test.js

k6 run --summary-export "$reportDir/summary.json" scenarios/large_file_test.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
```

---

## 📄 `scripts/run-rate-limit-test.ps1`

```powershell
# scripts/run-rate-limit-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/rate-limit-test_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🚫 Запуск теста рейт-лимитов (rate_limit_test.js)..." -ForegroundColor Red
k6 run -o influxdb=http://localhost:8086/k6 scenarios/rate_limit_test.js

k6 run --summary-export "$reportDir/summary.json" scenarios/rate_limit_test.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
```

---

## 📄 `scripts/run-unauthorized-test.ps1`

```powershell
# scripts/run-unauthorized-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/unauthorized-test_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🔒 Запуск теста без авторизации (unauthorized_access_test.js)..." -ForegroundColor Gray
k6 run -o influxdb=http://localhost:8086/k6 scenarios/unauthorized_access_test.js

k6 run --summary-export "$reportDir/summary.json" scenarios/unauthorized_access_test.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
```

---

## ▶️ Как использовать

```powershell
cd C:\Projects\load-testing-project

# Запустить любой тест
.\scripts\run-stress-test.ps1
.\scripts\run-fault-tolerance-test.ps1
# и т.д.
```

---

## 💡 Советы

- Для **soak-теста** запускай в фоне — он длится 30+ минут.
- Все отчёты сохраняются в `reports/` с уникальным именем.
- В Grafana **все запуски отображаются вместе** — фильтруй по `test_run_id` или времени.
- Можно создать **мастер-скрипт**, запускающий все тесты подряд (по желанию).

---

Теперь у тебя **полная гибкость**: каждый сценарий — независимый, с отчётом и мониторингом!

# scripts/run-rate-limit-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/rate-limit-test_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🚫 Запуск теста рейт-лимитов (rate_limit_test.js)..." -ForegroundColor Red
k6 run -o influxdb=http://localhost:8086/k6 scenarios/rate_limit_test.js

k6 run --summary-export "$reportDir/summary.json" scenarios/rate_limit_test.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
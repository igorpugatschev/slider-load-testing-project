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
# scripts/run-unauthorized-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/unauthorized-test_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🔒 Запуск теста без авторизации (unauthorized_access_test.js)..." -ForegroundColor Gray
k6 run -o influxdb=http://localhost:8086/k6 scenarios/unauthorized_access_test.js

k6 run --summary-export "$reportDir/summary.json" scenarios/unauthorized_access_test.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
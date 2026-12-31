# scripts/run-stress-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/stress-test_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🚀 Запуск стресс-теста (stress_convert_staged.js)..." -ForegroundColor Yellow
k6 run --env PPTX_FILE=dummy -o influxdb=http://localhost:8086/k6 scenarios/stress_convert_staged.js

k6 run --env PPTX_FILE=dummy --summary-export "$reportDir/summary.json" scenarios/stress_convert_staged.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
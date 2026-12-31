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
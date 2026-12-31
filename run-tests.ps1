# run-tests.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🚀 Комбинированного теста поиска максимальной нагрузки..." -ForegroundColor Green
k6 run -o influxdb=http://localhost:8086/k6 scenarios/combined_stress_test.js

Write-Host "✅ Тест завершён. Результаты в Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan

# Опционально: сохранить текстовый отчёт
k6 run scenarios/combined_stress_test.js --env PPTX_FILE=dummy --summary-export "$reportDir/summary.json"

Write-Host "📄 Summary сохранён: $reportDir/summary.json"
Write-Host "📁 Вся визуализация — в Grafana (история в InfluxDB)"
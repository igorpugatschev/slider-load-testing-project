# scripts/run-large-file-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/large-file-test_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "📦 Запуск теста больших файлов (large_file_test.js)..." -ForegroundColor DarkCyan
k6 run -o influxdb=http://localhost:8086/k6 scenarios/large_file_test.js

k6 run --summary-export "$reportDir/summary.json" scenarios/large_file_test.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
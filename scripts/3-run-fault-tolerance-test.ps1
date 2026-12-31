# scripts/run-fault-tolerance-test.ps1
$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/fault-tolerance_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force

Write-Host "🛡️ Запуск теста отказоустойчивости (fault_tolerance_test.js)..." -ForegroundColor Magenta
k6 run -o influxdb=http://localhost:8086/k6 scenarios/fault_tolerance_test.js

k6 run --summary-export "$reportDir/summary.json" scenarios/fault_tolerance_test.js

Write-Host "✅ Тест завершён. Grafana: http://localhost:3001/d/10005" -ForegroundColor Cyan
Write-Host "📄 Отчёт: $reportDir/summary.json"
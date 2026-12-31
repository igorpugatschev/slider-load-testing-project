# scripts/8-run-ci-smoke.ps1
param(
  [string]$Scenario = "scenarios/pptx_convert_core.js",
  [string]$PptxFile = "dummy",
  [double]$MinChecksRate = 0.95,
  [double]$MaxHttpReqFailedRate = 0.05
)

$ErrorActionPreference = "Stop"

$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "reports/ci-smoke_$timestamp"
New-Item -ItemType Directory -Path $reportDir -Force | Out-Null
$summaryPath = "$reportDir/summary.json"

Write-Host "Запуск CI smoke: $Scenario" -ForegroundColor Cyan
k6 run --env PPTX_FILE=$PptxFile --summary-export "$summaryPath" "$Scenario"

if (-not (Test-Path -LiteralPath $summaryPath)) {
  throw "Summary не создан: $summaryPath"
}

$summary = Get-Content -LiteralPath $summaryPath -Raw | ConvertFrom-Json

$checksRate = $null
$httpReqFailedRate = $null

if ($summary.metrics.checks -and $summary.metrics.checks.values) {
  $checksRate = [double]$summary.metrics.checks.values.rate
}

if ($summary.metrics.http_req_failed -and $summary.metrics.http_req_failed.values) {
  $httpReqFailedRate = [double]$summary.metrics.http_req_failed.values.rate
}

$failures = @()

if ($null -eq $checksRate) {
  $failures += "Не найдена метрика checks.rate"
}
elseif ($checksRate -lt $MinChecksRate) {
  $failures += "checks.rate=$checksRate ниже порога $MinChecksRate"
}

if ($null -eq $httpReqFailedRate) {
  $failures += "Не найдена метрика http_req_failed.rate"
}
elseif ($httpReqFailedRate -gt $MaxHttpReqFailedRate) {
  $failures += "http_req_failed.rate=$httpReqFailedRate выше порога $MaxHttpReqFailedRate"
}

Write-Host "Summary: $summaryPath" -ForegroundColor Yellow
Write-Host "checks.rate: $checksRate"
Write-Host "http_req_failed.rate: $httpReqFailedRate"

if ($failures.Count -gt 0) {
  Write-Host "CI SMOKE FAIL:" -ForegroundColor Red
  $failures | ForEach-Object { Write-Host "- $_" -ForegroundColor Red }
  exit 1
}

Write-Host "CI SMOKE PASS" -ForegroundColor Green

# scripts/0-preflight.ps1
param(
  [string]$BaseUrl = "https://dev.example.internal"
)

$ErrorActionPreference = "Stop"

function Assert-CommandExists {
  param([string]$Name)
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "Команда '$Name' не найдена в PATH"
  }
}

function Assert-PathExists {
  param([string]$PathToCheck)
  if (-not (Test-Path -LiteralPath $PathToCheck)) {
    throw "Отсутствует: $PathToCheck"
  }
}

Write-Host "== Preflight: инструменты ==" -ForegroundColor Cyan
Assert-CommandExists -Name "docker"
Assert-CommandExists -Name "k6"

Write-Host "== Preflight: Docker ==" -ForegroundColor Cyan
docker info | Out-Null

Write-Host "== Preflight: данные ==" -ForegroundColor Cyan
Assert-PathExists -PathToCheck "data/users.csv"
Assert-PathExists -PathToCheck "data/invalid_users.csv"
Assert-PathExists -PathToCheck "data/pptx_test_files/small.pptx"
Assert-PathExists -PathToCheck "data/pptx_test_files/dummy.pptx"
Assert-PathExists -PathToCheck "data/pptx_test_files/medium.pptx"

$users = Import-Csv -LiteralPath "data/users.csv"
if (-not $users -or $users.Count -lt 1) {
  throw "data/users.csv пустой или некорректный"
}

$invalidUsers = Import-Csv -LiteralPath "data/invalid_users.csv"
if (-not $invalidUsers -or $invalidUsers.Count -lt 1) {
  throw "data/invalid_users.csv пустой или некорректный"
}

$firstUser = $users[0]
if ([string]::IsNullOrWhiteSpace($firstUser.email) -or [string]::IsNullOrWhiteSpace($firstUser.password)) {
  throw "В первой строке users.csv нет email/password"
}

Write-Host "== Preflight: доступность BASE_URL ==" -ForegroundColor Cyan
try {
  $health = Invoke-WebRequest -Uri $BaseUrl -Method GET -TimeoutSec 15
  Write-Host "BASE_URL доступен: HTTP $($health.StatusCode)" -ForegroundColor Green
}
catch {
  Write-Warning "GET $BaseUrl неуспешен: $($_.Exception.Message)"
}

Write-Host "== Preflight: auth smoke ==" -ForegroundColor Cyan
$loginBody = @{ email = $firstUser.email; password = $firstUser.password } | ConvertTo-Json -Compress
try {
  $authRes = Invoke-RestMethod -Uri "$BaseUrl/api/v1/auth/login" -Method POST -Body $loginBody -ContentType "application/json" -TimeoutSec 20
  if (-not $authRes.success) {
    throw "Логин вернул success=false"
  }
  if (-not $authRes.data.access_token) {
    throw "Логин не вернул access_token"
  }
  Write-Host "Auth smoke пройден" -ForegroundColor Green
}
catch {
  throw "Auth smoke не пройден: $($_.Exception.Message)"
}

Write-Host "Preflight READY" -ForegroundColor Green

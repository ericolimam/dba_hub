<#
.SYNOPSIS
  Restaura uma cópia criada por scripts\backup.ps1.

.DESCRIPTION
  Substitui o conteúdo da base de dados indicada em backend/.env (ou em
  -DatabaseUrl) pelo conteúdo do ficheiro. Pare a aplicação antes de restaurar.
  Sem -Force, pede confirmação.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -File D:\Backups\dba_hub\dba_hub_20261218_020000.dump
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$File,
  [string]$DatabaseUrl,
  [string]$PgBin = "C:\Program Files\PostgreSQL\16\bin",
  [switch]$Force
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $File)) { throw "Ficheiro não encontrado: $File" }

if (-not $DatabaseUrl) {
  $envFile = Join-Path $PSScriptRoot "..\backend\.env"
  $line = Get-Content $envFile | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
  if (-not $line) { throw "DATABASE_URL não está definido em $envFile." }
  $DatabaseUrl = ($line -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
}
$connection = ($DatabaseUrl -split '\?')[0]
$target = ($connection -split '@')[-1]

$pgRestore = Join-Path $PgBin "pg_restore.exe"
if (-not (Test-Path $pgRestore)) {
  $found = Get-Command pg_restore -ErrorAction SilentlyContinue
  if (-not $found) { throw "pg_restore não encontrado. Indique a pasta com -PgBin." }
  $pgRestore = $found.Source
}

if (-not $Force) {
  $answer = Read-Host "Os dados atuais de $target vão ser substituídos. Escreva SIM para continuar"
  if ($answer -ne "SIM") { Write-Host "Cancelado."; exit 1 }
}

& $pgRestore --dbname=$connection --clean --if-exists --no-owner --no-privileges --single-transaction $File
if ($LASTEXITCODE -ne 0) { throw "pg_restore terminou com o código $LASTEXITCODE." }
Write-Host "Restauro concluído."

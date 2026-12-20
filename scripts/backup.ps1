<#
.SYNOPSIS
  Cópia de segurança da base de dados do DBA Hub (pg_dump, formato custom).

.DESCRIPTION
  Lê o DATABASE_URL de backend/.env (ou do parâmetro -DatabaseUrl), cria
  um ficheiro dba_hub_AAAAMMDD_HHmmss.dump na pasta de destino e apaga as
  cópias com mais de -RetentionDays dias. As imagens estão na base de dados
  (tabela images), por isso o ficheiro contém todos os dados da aplicação.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -Destination D:\Backups\dba_hub -RetentionDays 30
#>
[CmdletBinding()]
param(
  [string]$Destination = (Join-Path $PSScriptRoot "..\backups"),
  [int]$RetentionDays = 14,
  [string]$DatabaseUrl,
  [string]$PgBin = "C:\Program Files\PostgreSQL\16\bin"
)

$ErrorActionPreference = "Stop"

function Get-DatabaseUrl {
  $envFile = Join-Path $PSScriptRoot "..\backend\.env"
  if (-not (Test-Path $envFile)) { throw "Não encontrei $envFile. Indique -DatabaseUrl." }
  $line = Get-Content $envFile | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
  if (-not $line) { throw "DATABASE_URL não está definido em $envFile." }
  return ($line -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
}

if (-not $DatabaseUrl) { $DatabaseUrl = Get-DatabaseUrl }
# O Prisma acrescenta ?schema=public, que o libpq não aceita.
$connection = ($DatabaseUrl -split '\?')[0]

$pgDump = Join-Path $PgBin "pg_dump.exe"
if (-not (Test-Path $pgDump)) {
  $found = Get-Command pg_dump -ErrorAction SilentlyContinue
  if (-not $found) { throw "pg_dump não encontrado. Indique a pasta com -PgBin." }
  $pgDump = $found.Source
}

New-Item -ItemType Directory -Force -Path $Destination | Out-Null
$file = Join-Path (Resolve-Path $Destination) ("dba_hub_{0}.dump" -f (Get-Date -Format "yyyyMMdd_HHmmss"))

Write-Host "A criar $file ..."
& $pgDump --dbname=$connection --format=custom --no-owner --no-privileges --file=$file
if ($LASTEXITCODE -ne 0) {
  if (Test-Path $file) { Remove-Item $file -Force }
  throw "pg_dump terminou com o código $LASTEXITCODE."
}

$size = [math]::Round((Get-Item $file).Length / 1MB, 2)
Write-Host "Cópia criada ($size MB)."

if ($RetentionDays -gt 0) {
  $limit = (Get-Date).AddDays(-$RetentionDays)
  Get-ChildItem -Path $Destination -Filter "dba_hub_*.dump" |
    Where-Object { $_.LastWriteTime -lt $limit } |
    ForEach-Object {
      Write-Host "A apagar cópia antiga: $($_.Name)"
      Remove-Item $_.FullName -Force
    }
}

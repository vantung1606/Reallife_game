# Creates .env with random secrets. Never overwrites an existing file.
$ErrorActionPreference = 'Stop'
$path = Join-Path $PSScriptRoot '..\.env'
if (Test-Path $path) { Write-Host '.env already exists; left unchanged.'; exit 0 }
function New-Secret([int]$Bytes = 32) {
  $buffer = New-Object byte[] $Bytes
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($buffer); $rng.Dispose()
  -join ($buffer | ForEach-Object { $_.ToString('x2') })
}
$secrets = 'POSTGRES_PASSWORD','REALM_OWNER_PASSWORD','REALM_APP_PASSWORD','NAKAMA_DB_PASSWORD','REDIS_PASSWORD','JWT_KEY','INTERNAL_KEY',
  'NAKAMA_SERVER_KEY','NAKAMA_SESSION_KEY','NAKAMA_REFRESH_KEY','NAKAMA_HTTP_KEY','NAKAMA_CONSOLE_KEY'
$lines = Get-Content (Join-Path $PSScriptRoot '..\.env.example') | ForEach-Object {
  $name = ($_ -split '=')[0]
  if ($secrets -contains $name) { "$name=$(New-Secret)" }
  elseif ($name -in 'TEST_ACCOUNT_PASSWORD','NAKAMA_CONSOLE_PASSWORD') { "$name=$(New-Secret 9)" }
  else { $_ }
}
[IO.File]::WriteAllLines($path, $lines)
Write-Host 'Created .env with random secrets.'

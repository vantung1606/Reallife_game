# Usage: Tools\realm.ps1 up | down | status | logs [service] | test | tools | backup | restore <file> [-Force]
param([Parameter(Mandatory)][ValidateSet('up','down','status','logs','test','tools','backup','restore')][string]$Command, [string]$Target, [switch]$Force)
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$compose = 'compose','--env-file',"$root\.env",'-f',"$root\Docker\docker-compose.yml",'-f',"$root\Docker\docker-compose.dev.yml"
function Invoke-Compose { & docker @compose @args; if ($LASTEXITCODE -ne 0) { Write-Error "docker compose $($args[0]) failed ($LASTEXITCODE)"; exit 1 } }
switch ($Command) {
  'up'     { Invoke-Compose up -d --build --wait api nakama mailpit; Invoke-Compose ps }
  'down'   { Invoke-Compose --profile tools --profile test down }   # volumes are kept
  'status' { Invoke-Compose ps -a }
  'logs'   { if ($Target) { Invoke-Compose logs --tail 100 $Target } else { Invoke-Compose logs --tail 50 } }
  'tools'  { Invoke-Compose --profile tools up -d adminer }
  'test'   {
    Invoke-Compose --profile test build tests
    Invoke-Compose --profile test up --no-deps --no-log-prefix --exit-code-from tests tests
  }
  'backup' {
    New-Item -ItemType Directory -Force "$root\Backups" | Out-Null
    $name = "realm-$(Get-Date -Format yyyyMMdd-HHmmss).dump"
    Invoke-Compose exec -T postgres pg_dump -U postgres -Fc -f /tmp/backup.dump realm
    Invoke-Compose cp postgres:/tmp/backup.dump "$root\Backups\$name"
    Invoke-Compose exec -T postgres rm /tmp/backup.dump
    Write-Host "Backup: $root\Backups\$name"
  }
  'restore' {
    if (-not (Test-Path $Target)) { Write-Error 'Give the path of a backup file.'; exit 1 }
    # Restores beside the live database and checks it. -Force then swaps it in and keeps the old one.
    Invoke-Compose cp (Resolve-Path $Target).Path postgres:/tmp/restore.dump
    Invoke-Compose exec -T postgres dropdb -U postgres --if-exists realm_restore
    Invoke-Compose exec -T postgres createdb -U postgres -O realm_owner realm_restore
    Invoke-Compose exec -T postgres pg_restore -U postgres --exit-on-error -d realm_restore /tmp/restore.dump
    Invoke-Compose exec -T postgres psql -U postgres -d realm_restore -v ON_ERROR_STOP=1 -c "SELECT (SELECT count(*) FROM realm.users) users, (SELECT count(*) FROM realm.land_parcels) parcels, (SELECT coalesce(sum(balance),0) FROM realm.ledger_accounts) ledger_sum_must_be_0"
    if (-not $Force) { Write-Host 'Verified in database "realm_restore". Run again with -Force to make it live.'; exit 0 }
    $old = "realm_before_$(Get-Date -Format yyyyMMddHHmmss)"
    Invoke-Compose stop api
    Invoke-Compose exec -T postgres psql -U postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE realm RENAME TO $old" -c "ALTER DATABASE realm_restore RENAME TO realm" -c "REVOKE CONNECT ON DATABASE realm FROM PUBLIC" -c "REVOKE TEMPORARY ON DATABASE realm FROM PUBLIC" -c "GRANT CONNECT ON DATABASE realm TO realm_app"
    Invoke-Compose start api
    Write-Host "Restored. The previous database is kept as $old."
  }
}

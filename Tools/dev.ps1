# Runs REALM directly on Windows, without containers.
#   Tools\dev.ps1 setup    first time: secrets, database cluster, roles, npm packages, build
#   Tools\dev.ps1 start    database + API; the API also serves the built game at http://127.0.0.1:8090
#   Tools\dev.ps1 start -Play   the same with an empty city in a database of its own, for Tools\tests; it is made anew each time
#   Tools\dev.ps1 stop | status | database | migrate | build | test | backup
param([Parameter(Position = 0)][ValidateSet('setup','database','start','stop','status','migrate','build','test','backup')][string]$Command = 'start', [switch]$LoadTest, [switch]$Play, [string]$Only, [int]$Residents, [double]$Hour = -1, [int]$BuildSeconds, [int]$DaySeconds, [int]$VoteSeconds, [int]$ShopSeconds, [int]$GardenPace, [int]$FarmPace, [int]$IncidentSeconds, [ValidateSet('','theft','quarrel','faint','fire')][string]$Incident, [ValidateSet('','clear','cloudy','wind','fog','rain','storm')][string]$Weather, [ValidateSet('','none','music','market','cleanup')][string]$Festival)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$runtime = Join-Path $root '.runtime'; $data = Join-Path $runtime 'pgdata'; $logs = Join-Path $runtime 'logs'; $pg = Join-Path $runtime 'pgsql\bin'
$dotnet = Join-Path $runtime 'dotnet\dotnet.exe'; if (-not (Test-Path $dotnet)) { $dotnet = 'dotnet' }
$pgPort = 5433; $apiPort = 8090; $pidFile = Join-Path $runtime 'api.pid'; $city = if ($Play) { 'realm_play' } else { 'realm' }
if ($dotnet -ne 'dotnet') { $env:DOTNET_ROOT = Split-Path $dotnet }
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'; $env:DOTNET_NOLOGO = '1'
New-Item -ItemType Directory -Force $logs | Out-Null

function Read-Secrets {
  $values = @{}
  foreach ($line in Get-Content (Join-Path $root '.env')) { if ($line -match '^([A-Z_]+)=(.*)$') { $values[$matches[1]] = $matches[2] } }
  $values
}
function Invoke-Checked([string]$File, [string[]]$Arguments) { & $File @Arguments; if ($LASTEXITCODE -ne 0) { throw "$([IO.Path]::GetFileName($File)) failed with exit code $LASTEXITCODE" } }
function Get-Connection([string]$User, [string]$Password, [string]$Database, [int]$Pool) { "Host=127.0.0.1;Port=$pgPort;Username=$User;Password=$Password;Database=$Database;Maximum Pool Size=$Pool;Search Path=realm,public" }
function Test-Port([int]$Port) { $c = New-Object Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', $Port); $true } catch { $false } finally { $c.Dispose() } }

function Start-Database {
  if (Test-Port $pgPort) { return }
  # A separate process with its own handles: pg_ctl started inline would keep this console open.
  $p = Start-Process (Join-Path $pg 'pg_ctl.exe') -ArgumentList "start -w -t 60 -D `"$data`" -l `"$logs\postgres.log`"" -WindowStyle Hidden -PassThru
  if (-not $p.WaitForExit(70000)) { throw 'PostgreSQL did not start in time.' }
  if (-not (Test-Port $pgPort)) { throw "PostgreSQL did not start. See $logs\postgres.log" }
}
function Initialize-Database($s) {
  if (Test-Path (Join-Path $data 'PG_VERSION')) { return }
  $pw = Join-Path $runtime 'pw.tmp'
  try { [IO.File]::WriteAllText($pw, $s.POSTGRES_PASSWORD); Invoke-Checked (Join-Path $pg 'initdb.exe') @('-D', $data, '-U', 'postgres', '-A', 'scram-sha-256', '-E', 'UTF8', '--locale=C', '--pwfile', $pw) | Out-Null }
  finally { Remove-Item $pw -Force -ErrorAction SilentlyContinue }
  # Sized for a development machine with little free memory.
  [IO.File]::AppendAllText((Join-Path $data 'postgresql.conf'), "`nlisten_addresses = '127.0.0.1'`nport = $pgPort`nshared_buffers = 96MB`nwork_mem = 4MB`nmaintenance_work_mem = 48MB`nmax_connections = 60`nmax_worker_processes = 4`nmax_parallel_workers_per_gather = 0`nautovacuum_max_workers = 2`nlog_min_duration_statement = 500`n")
  Start-Database
  $env:PGPASSWORD = $s.POSTGRES_PASSWORD
  try { Invoke-Checked (Join-Path $pg 'psql.exe') @('-q', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', $pgPort, '-U', 'postgres', '-v', "owner_pw=$($s.REALM_OWNER_PASSWORD)", '-v', "app_pw=$($s.REALM_APP_PASSWORD)", '-f', (Join-Path $root 'Database\Setup\roles.sql')) }
  finally { $env:PGPASSWORD = $null }
}
# The integration tests run in two halves at the same time, each with a database of its own.
function Initialize-TestDatabases($s) {
  $env:PGPASSWORD = $s.POSTGRES_PASSWORD; $psql = Join-Path $pg 'psql.exe'; $login = @('-q', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', $pgPort, '-U', 'postgres')
  try {
    foreach ($name in 'realm_test_1', 'realm_test_2') {
      if ((& $psql @login -tAc "SELECT 1 FROM pg_database WHERE datname = '$name'") -eq '1') { continue }
      foreach ($sql in "CREATE DATABASE $name OWNER realm_owner", "REVOKE CONNECT ON DATABASE $name FROM PUBLIC", "GRANT CONNECT ON DATABASE $name TO realm_app") { Invoke-Checked $psql ($login + @('-c', $sql)) }
    }
  } finally { $env:PGPASSWORD = $null }
}
function Reset-PlayDatabase($s) {
  Start-Database; $env:PGPASSWORD = $s.POSTGRES_PASSWORD; $psql = Join-Path $pg 'psql.exe'
  try { foreach ($sql in 'DROP DATABASE IF EXISTS realm_play WITH (FORCE)', 'CREATE DATABASE realm_play OWNER realm_owner', 'REVOKE CONNECT ON DATABASE realm_play FROM PUBLIC', 'GRANT CONNECT ON DATABASE realm_play TO realm_app') { Invoke-Checked $psql @('-q', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', $pgPort, '-U', 'postgres', '-c', $sql) } } finally { $env:PGPASSWORD = $null }
}
function Update-Database($s) {
  Start-Database
  $env:REALM_OWNER_CONNECTION = Get-Connection 'realm_owner' $s.REALM_OWNER_PASSWORD $city 4
  $env:REALM_MIGRATIONS_DIR = Join-Path $root 'Database\Migrations'; $env:REALM_SEEDS_DIR = Join-Path $root 'Database\Seeds'
  $env:REALM_ENVIRONMENT = 'Development'; $env:REALM_TEST_ACCOUNT_PASSWORD = $s.TEST_ACCOUNT_PASSWORD
  Invoke-Checked $dotnet @((Join-Path $root 'Backend\src\Realm.Migrator\bin\Release\net10.0\Realm.Migrator.dll'))
}
function Stop-Api {
  if (-not (Test-Path $pidFile)) { return }
  $p = Get-Process -Id (Get-Content $pidFile) -ErrorAction SilentlyContinue
  if ($p -and $p.ProcessName -eq 'dotnet') { Stop-Process -Id $p.Id -Force; $p.WaitForExit() }
  Remove-Item $pidFile
}
function Set-ApiEnvironment($s, [string]$Database) {
  $env:Realm__Database = Get-Connection 'realm_app' $s.REALM_APP_PASSWORD $Database 20
  $env:Realm__JwtKey = $s.JWT_KEY; $env:Realm__InternalKey = $s.INTERNAL_KEY; $env:Realm__MailFrom = $s.MAIL_FROM; $env:Realm__MailDirectory = Join-Path $runtime 'mail'
}
function Start-Api($s) {
  Stop-Api
  if (Test-Port $apiPort) { throw "Port $apiPort is used by another program." }
  $env:ASPNETCORE_ENVIRONMENT = 'Development'; $env:ASPNETCORE_URLS = "http://127.0.0.1:$apiPort"; $env:DOTNET_gcServer = '0'
  Set-ApiEnvironment $s $city; Set-Content (Join-Path $runtime 'city') $city; if ($LoadTest) { $env:Realm__AuthRequestsPerMinute = '1000'; $env:Realm__RequestsPerMinute = '10000' }   # sign-up limits raised for Tools\tests\crowd.mjs only
  if ($Residents) { $env:Realm__Residents = "$Residents" }   # start -Residents 1000: another size of the population
  if ($BuildSeconds) { $env:Realm__BuildSeconds = "$BuildSeconds" }   # start -BuildSeconds 20: houses grow quickly, for Tools\tests\build.mjs only
  if ($DaySeconds) { $env:Realm__CityDaySeconds = "$DaySeconds" }   # start -DaySeconds 5: the city grows quickly
  if ($VoteSeconds) { $env:Realm__VoteSeconds = "$VoteSeconds" }
  if ($ShopSeconds) { $env:Realm__ShopHourSeconds = "$ShopSeconds" }   # start -ShopSeconds 5: an hour of trade every five seconds, for Tools\tests\business.mjs only
  if ($GardenPace) { $env:Realm__GardenPace = "$GardenPace" }   # start -GardenPace 60: plants need a second instead of a minute, for Tools\tests\garden.mjs only
  if ($FarmPace) { $env:Realm__FarmPace = "$FarmPace" }   # start -FarmPace 60: crops of the farm land need a second instead of a minute, for Tools\tests\farm.mjs only
  if ($IncidentSeconds) { $env:Realm__IncidentSeconds = "$IncidentSeconds" }   # start -IncidentSeconds 12 -Incident fire: something happens at once near every player, for Tools\tests\safety.mjs only
  if ($Incident) { $env:Realm__IncidentKind = $Incident }
  if ($Festival) { $env:Realm__Festival = $Festival }   # start -Festival music: one festival all day long
  if ($Weather) { $env:Realm__Weather = $Weather }   # start -Weather rain: the same weather all day
  if ($Hour -ge 0) { $env:Realm__Hour = $Hour.ToString([Globalization.CultureInfo]::InvariantCulture) }   # start -Hour 17: the city begins at five in the afternoon
  $env:Realm__WebRoot = Join-Path $root 'WebClient\dist'
  $p = Start-Process $dotnet -ArgumentList "`"$(Join-Path $root 'Backend\src\Realm.Api\bin\Release\net10.0\Realm.Api.dll')`"" -WorkingDirectory (Join-Path $root 'Backend\src\Realm.Api') -WindowStyle Hidden -PassThru -RedirectStandardOutput "$logs\api.log" -RedirectStandardError "$logs\api.err.log"
  Set-Content $pidFile $p.Id
  for ($i = 0; $i -lt 60 -and -not (Test-Port $apiPort); $i++) { if ($p.HasExited) { throw "API stopped. See $logs\api.err.log" }; Start-Sleep -Milliseconds 500 }
  if (-not (Test-Port $apiPort)) { throw "API did not start. See $logs\api.log" }
}
function Build-Backend { Invoke-Checked $dotnet @('build', (Join-Path $root 'Backend\Realm.slnx'), '-c', 'Release', '-nodeReuse:false', '-v', 'q') }
function Build-Web { Push-Location (Join-Path $root 'WebClient'); try { if (-not (Test-Path node_modules)) { Invoke-Checked 'npm.cmd' @('ci') }; Invoke-Checked 'npm.cmd' @('run', 'build') } finally { Pop-Location } }

if (-not (Test-Path (Join-Path $root '.env'))) { & (Join-Path $PSScriptRoot 'init-env.ps1') }
$s = Read-Secrets
switch ($Command) {
  'setup'   { if (-not (Test-Path (Join-Path $pg 'initdb.exe'))) { throw "Unzip the PostgreSQL 17 Windows binaries so that $pg\initdb.exe exists." }; Stop-Api; Initialize-Database $s; Build-Backend; Update-Database $s; Build-Web; Write-Host 'Ready. Run Tools\dev.ps1 start' }
  'database' { Initialize-Database $s; Update-Database $s }
  'build'   { Stop-Api; Build-Backend; Build-Web }
  'migrate' { Update-Database $s }
  'start'   { Stop-Api; if ($Play) { Reset-PlayDatabase $s }; Update-Database $s; Start-Api $s; Write-Host "REALM: http://127.0.0.1:$apiPort" }
  'stop'    { Stop-Api; if (Test-Port $pgPort) { Invoke-Checked (Join-Path $pg 'pg_ctl.exe') @('stop', '-D', $data, '-m', 'fast') } }
  'status'  { "database: $(Test-Port $pgPort)"; "api: $(Test-Port $apiPort)" }
  'test'    {
    Start-Database
    Initialize-TestDatabases $s; $env:REALM_DATABASE_DIR = Join-Path $root 'Database'
    # The suites are already built; the three parts run at the same time and share nothing.
    $parts = @(@('UnitTests', 'UnitTests', ''), @('IntegrationTests-1', 'IntegrationTests', 'FullyQualifiedName~WorkTests'), @('IntegrationTests-2', 'IntegrationTests', 'FullyQualifiedName!~WorkTests'))
    # One test while working on it: dev.ps1 test -Only Part_of_its_name
    if ($Only) { $parts = @(, @('IntegrationTests-1', 'IntegrationTests', "FullyQualifiedName~$Only")) }
    $runs = foreach ($part in $parts) {
      $database = "realm_test_$(if ($part[0].EndsWith('-2')) { 2 } else { 1 })"
      $env:TEST_OWNER_CONNECTION = Get-Connection 'realm_owner' $s.REALM_OWNER_PASSWORD $database 10; Set-ApiEnvironment $s $database
      $filter = if ($part[2]) { " --filter `"$($part[2])`"" } else { '' }
      $run = Start-Process $dotnet -ArgumentList "test `"$root\Backend\tests\Realm.$($part[1])`" -c Release --no-build --logger `"console;verbosity=normal`"$filter" -NoNewWindow -PassThru -RedirectStandardOutput "$logs\$($part[0]).log"
      $null = $run.Handle; $run   # without the handle, the exit code of a part that ends early is lost
    }
    foreach ($r in $runs) { $r.WaitForExit() }
    Get-Content "$logs\UnitTests.log", "$logs\IntegrationTests-1.log", "$logs\IntegrationTests-2.log" | Select-Object -Last 400
    if ($runs | Where-Object { $_.ExitCode -ne 0 }) { throw 'Tests failed.' }
  }
  'backup'  {
    Start-Database; $file = Join-Path $root "Backups\realm-$(Get-Date -Format yyyyMMdd-HHmmss).dump"; New-Item -ItemType Directory -Force (Split-Path $file) | Out-Null
    $env:PGPASSWORD = $s.REALM_OWNER_PASSWORD
    try { Invoke-Checked (Join-Path $pg 'pg_dump.exe') @('-h', '127.0.0.1', '-p', $pgPort, '-U', 'realm_owner', '-Fc', '-f', $file, 'realm') } finally { $env:PGPASSWORD = $null }
    Write-Host "Saved $file"
  }
}

param(
  [switch]$Uninstall,
  [int]$IntervalMinutes = 10,
  [string]$TaskName = 'REALM_AutoPost'
)

$ErrorActionPreference = 'Stop'

if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "Removed scheduled task '$TaskName'."
  exit 0
}

$node = (Get-Command node -ErrorAction Stop).Source
$script = Join-Path $PSScriptRoot 'autopost.mjs'
if (-not (Test-Path $script)) {
  throw "Missing script: $script"
}
if ($IntervalMinutes -lt 1) {
  throw "IntervalMinutes must be >= 1."
}

$action = New-ScheduledTaskAction -Execute $node -Argument "`"$script`" --once" -WorkingDirectory $PSScriptRoot
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes $IntervalMinutes)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description "REALM AutoPost scheduler (Facebook Page + TikTok API v2)" -Force | Out-Null
Write-Host "Registered scheduled task '$TaskName' (every $IntervalMinutes min)."
Write-Host "Test manually anytime: node `"$script`" --status"
Write-Host "Remove task anytime:   .\install-schedule.ps1 -Uninstall"


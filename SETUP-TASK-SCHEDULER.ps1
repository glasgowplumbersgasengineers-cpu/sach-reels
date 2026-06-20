# SETUP-TASK-SCHEDULER.ps1 — register the SACH reels pipeline as a daily Windows task.
# Phase A: runs ingest+build+render only (no posting). Edit -Post into the action when going live.
# Run this script once in an elevated PowerShell.

$taskName = "SachReelsDaily"
$dir = $PSScriptRoot
$pwsh = (Get-Command pwsh -ErrorAction SilentlyContinue)?.Source
if (-not $pwsh) { $pwsh = "powershell.exe" }

$action = New-ScheduledTaskAction -Execute $pwsh `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$dir\run.ps1`"" `
  -WorkingDirectory $dir

# Run a few times a day to keep up with the news cycle. Adjust as needed.
$triggers = @(
  New-ScheduledTaskTrigger -Daily -At 8:00am
  New-ScheduledTaskTrigger -Daily -At 1:00pm
  New-ScheduledTaskTrigger -Daily -At 7:00pm
)

$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2) `
  -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 10)

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers `
  -Settings $settings -Description "SACH autonomous news reels (Phase A: render to out/)" -Force

Write-Host "Registered task '$taskName'. View with: Get-ScheduledTask $taskName"

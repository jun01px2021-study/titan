# Runs a command in the capture VM's signed-in desktop (desktop.ps1) and
# returns at once: a scheduled task that runs only in the interactive
# session, as the same admin. Output goes to C:\rig\logs\<name>.log.
#
#   run-in-desktop.ps1 -Name mapshot -Command 'C:\rig\bun\bun.exe scripts/game/mapshot/index.ts --maps cp_badlands'
param(
	[Parameter(Mandatory = $true)][string]$Name,
	[Parameter(Mandatory = $true)][string]$Command,
	[string]$Dir = "C:\rig\src"
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force C:\rig\logs | Out-Null
$log = "C:\rig\logs\$Name.log"
$wrapper = "C:\rig\logs\$Name.cmd"
Set-Content -Encoding ascii $wrapper @(
	"@echo off",
	"cd /d `"$Dir`"",
	"set MAPSHOT_SHARP=C:\rig\sharp\node_modules\sharp",
	"set PATH=C:\rig\bun;C:\Program Files\Git\cmd;%PATH%",
	"$Command > `"$log`" 2>&1",
	"echo EXIT %ERRORLEVEL% >> `"$log`""
)
$session = (Get-Process -Name explorer -IncludeUserName -ErrorAction SilentlyContinue | Where-Object { $_.UserName -like "*\$env:USERNAME" }).Count
if ($session -eq 0) {
	throw "nobody is signed in to the desktop; run desktop.ps1 and wait for the reboot"
}
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"$wrapper`""
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Hours 6) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName "rig-$Name" -Action $action -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName "rig-$Name"
"started rig-$Name; log $log"

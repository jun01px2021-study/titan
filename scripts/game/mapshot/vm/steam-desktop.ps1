# The desktop half of steam-login.ps1: takes the rig's account from the pipe,
# starts Steam signed in with it and answers Steam Guard with the code from
# the shared secret. Logs what it sees (window titles), never the account.
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\steam-guard.ps1"
Add-Type -AssemblyName System.Windows.Forms
$shell = New-Object -ComObject WScript.Shell
$steamDir = "${env:ProgramFiles(x86)}\Steam"

function Write-Step([string]$Text) { "$(Get-Date -Format HH:mm:ss) $Text" }
function Test-SignedIn {
	$v = (Get-ItemProperty "HKCU:\Software\Valve\Steam\ActiveProcess" -Name ActiveUser -ErrorAction SilentlyContinue).ActiveUser
	return [bool]($v -and $v -ne 0)
}
function Get-Windows {
	Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { "$($_.ProcessName):$($_.MainWindowTitle)" }
}
# SendKeys reads + ^ % ~ ( ) { } [ ] as commands: send them as plain letters.
function ConvertTo-Keys([string]$Text) {
	($Text.ToCharArray() | ForEach-Object { if ("+^%~(){}[]".Contains($_)) { "{$_}" } else { "$_" } }) -join ""
}

$server = New-Object IO.Pipes.NamedPipeServerStream("rig-steam", [IO.Pipes.PipeDirection]::In, 1, [IO.Pipes.PipeTransmissionMode]::Byte, [IO.Pipes.PipeOptions]::Asynchronous)
$wait = $server.BeginWaitForConnection($null, $null)
if (-not $wait.AsyncWaitHandle.WaitOne(180000)) { Write-Step "no account handed over in 180 s"; exit 1 }
$server.EndWaitForConnection($wait)
$reader = New-Object IO.StreamReader($server)
$user = $reader.ReadLine(); $pass = $reader.ReadLine(); $secret = $reader.ReadLine()
$server.Dispose()

Get-Process steam, steamwebhelper -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 3
Write-Step "starting Steam"
Start-Process "$steamDir\steam.exe" -ArgumentList "-login", $user, $pass, "-silent"
$typed = $false; $guarded = 0
$end = (Get-Date).AddMinutes(10)
while ((Get-Date) -lt $end) {
	Start-Sleep 10
	if (Test-SignedIn) { Write-Step "signed in"; exit 0 }
	$windows = @(Get-Windows)
	Write-Step ("windows: " + ($windows -join " | "))
	$guard = $windows | Where-Object { $_ -match "Steam Guard|code|Sign in|Steam$" } | Select-Object -First 1
	if (-not $guard) { continue }
	$title = $guard.Split(":", 2)[1]
	if (-not $shell.AppActivate($title)) { continue }
	Start-Sleep 1
	if ($guard -match "Sign in" -and -not $typed) {
		Write-Step "typing the account into '$title'"
		[Windows.Forms.SendKeys]::SendWait((ConvertTo-Keys $user) + "{TAB}" + (ConvertTo-Keys $pass) + "{ENTER}")
		$typed = $true
	} elseif ($guarded -lt 3 -and ($typed -or $guard -match "Guard|code")) {
		Write-Step "entering the Steam Guard code in '$title'"
		[Windows.Forms.SendKeys]::SendWait((Get-SteamGuardCode $secret) + "{ENTER}")
		$guarded += 1
	}
}
Write-Step "not signed in after 10 minutes"
exit 1

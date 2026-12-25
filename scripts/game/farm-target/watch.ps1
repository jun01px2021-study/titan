# Watcher of the farm target (titantf/titan#1950, game/server/IDLE-SERVER.md): starts TF2 on the machine of our own
# Steam account while the website says it may play, and closes it at once when it says no or nothing. It starts and
# closes programs and looks if they run. It presses no keys, moves no mouse, reads no game memory, changes no game file.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File watch.ps1 -Folder C:\farm
#
# The folder. Only an administrator may change it and the scripts, except `state`, where the desktop's user writes:
#   settings.json      { "server": "host:port", "name": "the account's name in the game" }, only on the machine
#   ON                 the switch, any content. Without this file TF2 is closed and stays closed. A person makes it
#   state\STOPPED      the watcher gave up, with the reason. A person looks, then deletes it
#   state\status.json  what it does now, written every 5 seconds. Older than a minute: the watcher is not running
#   state\watch.log    each change, without names or addresses
param(
	[Parameter(Mandatory)] [string] $Folder,
	[string] $Url = 'https://titan.tf/api/tradebot/farm-target',
	[int] $Every = 5
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'rules.ps1')
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$state = Join-Path $Folder 'state'
$settings = Get-Content (Join-Path $Folder 'settings.json') -Raw | ConvertFrom-Json
$minFree = if ($settings.minFree) { [int] $settings.minFree } else { 8 }
$gameNames = 'tf_win64', 'tf', 'hl2'
$options = '-applaunch 440 -windowed -w 640 -h 480 -novid -nosound -low -nojoy -nostartupsound -nobrowser +fps_max 30'

$one = New-Object Threading.Mutex($false, 'Global\TitanFarmTarget')
if (-not $one.WaitOne(0)) { throw 'The watcher runs already.' }

function Write-Line([string] $text) {
	$log = Join-Path $state 'watch.log'
	if ((Test-Path $log) -and (Get-Item $log).Length -gt 1MB) { Move-Item $log "$log.old" -Force }
	Add-Content $log ('{0:yyyy-MM-dd HH:mm:ss} UTC {1}' -f [DateTime]::UtcNow, $text) -Encoding UTF8
}

# One question to the game server (Valve's public server queries), or $null.
function Send-Query([Net.Sockets.UdpClient] $udp, [byte[]] $question, [byte[]] $ending) {
	$from = New-Object Net.IPEndPoint([Net.IPAddress]::Any, 0)
	$ask = [byte[]] ($question + $ending)
	for ($i = 0; $i -lt 3; $i++) {
		[void] $udp.Send($ask, $ask.Length)
		$reply = $udp.Receive([ref] $from)
		if ($reply.Length -lt 6 -or $reply[0] -ne 255) { return $null }
		if ($reply[4] -ne 0x41) { return , $reply }
		$ask = [byte[]] ($question + $reply[5..8]) # it wants its number back first
	}
	return $null
}

# Free slots, and is our account there? Both $null without an answer.
function Get-Server {
	$seen = @{ free = $null; listed = $null }
	$udp = $null
	try {
		$place = $settings.server -split ':'
		$udp = New-Object Net.Sockets.UdpClient
		$udp.Client.ReceiveTimeout = 2000
		$udp.Connect($place[0], [int] $place[1])
		$four = [byte[]] (255, 255, 255, 255)
		$info = Send-Query $udp ([byte[]] ($four + 0x54 + [Text.Encoding]::ASCII.GetBytes('Source Engine Query') + 0)) @()
		if ($null -eq $info -or $info[4] -ne 0x49) { return $seen }
		$at = 6
		foreach ($text in 1..4) { while ($info[$at] -ne 0) { $at++ }; $at++ } # name, map, folder, game
		$free = $info[$at + 3] - $info[$at + 2]
		$list = Send-Query $udp ([byte[]] ($four + 0x55)) $four
		if ($null -eq $list -or $list[4] -ne 0x44) { return $seen }
		$names = @()
		$at = 6
		while ($at -lt $list.Length) {
			$start = ++$at
			while ($at -lt $list.Length -and $list[$at] -ne 0) { $at++ }
			$names += [Text.Encoding]::UTF8.GetString($list, $start, $at - $start)
			$at += 9 # the end of the name, score and time
		}
		$seen.free = $free
		$seen.listed = $names -ccontains $settings.name
	} catch { } finally { if ($udp) { $udp.Close() } }
	$seen
}

function Get-Game { @(Get-Process -Name $gameNames -ErrorAction SilentlyContinue) }

function Close-Game {
	Get-Game | ForEach-Object { [void] $_.CloseMainWindow() }
	for ($i = 0; $i -lt 10 -and (Get-Game).Count; $i++) { Start-Sleep -Milliseconds 500 }
	Get-Game | Stop-Process -Force -ErrorAction SilentlyContinue
}

function Get-Steam {
	$key = Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue
	$now = Get-ItemProperty 'HKCU:\Software\Valve\Steam\ActiveProcess' -ErrorAction SilentlyContinue
	$file = if ($key.SteamPath) { Join-Path $key.SteamPath 'steamapps\appmanifest_440.acf' }
	$install = if ($file -and (Test-Path $file)) { [regex]::Match((Get-Content $file -Raw), '"StateFlags"\s+"(\d+)"').Groups[1].Value }
	@{
		exe = $key.SteamExe
		runs = @(Get-Process -Name 'steam' -ErrorAction SilentlyContinue).Count -gt 0
		signedIn = [bool] $now.ActiveUser
		updating = $install -ne '4' # 4 = installed, nothing to do
	}
}

$memory = New-FarmMemory
$stopped = Join-Path $state 'STOPPED'
$said = ''
$yesAt = $null
$server = @{ free = $null; listed = $null }
$serverAt = $null
$clock = [Diagnostics.Stopwatch]::StartNew() # not the time of day, which can jump
Write-Line 'the watcher starts'
try {
	while ($true) {
		$now = $clock.Elapsed.TotalSeconds
		if (Test-Path $stopped) {
			if (-not $memory.stopped) { $memory.stopped = 'STOPPED is there' }
		} elseif ($memory.stopped) {
			$memory = New-FarmMemory
		}
		try {
			$answer = Invoke-RestMethod $Url -TimeoutSec 5
			$yesAt = if ($answer.wanted -is [bool] -and $answer.wanted) { $now } else { $null }
		} catch { } # a yes counts for 15 seconds, as on the game server
		if ($null -eq $serverAt -or $now - $serverAt -ge 30) {
			$server = Get-Server
			$serverAt = $now
		}
		$steam = Get-Steam
		$see = @{
			on = Test-Path (Join-Path $Folder 'ON')
			wanted = $null -ne $yesAt -and $clock.Elapsed.TotalSeconds - $yesAt -lt 15
			steam = $steam.runs
			signedIn = $steam.signedIn
			updating = $steam.updating
			game = (Get-Game).Count -gt 0
			listed = $server.listed
			free = $server.free
		}
		$step = Get-FarmStep $now $see $memory $minFree
		if ($step.do -eq 'close') { Close-Game }
		if ($step.do -eq 'start') { Start-Process $steam.exe "$options +connect $($settings.server)" }
		if ($memory.stopped -and -not (Test-Path $stopped)) { Set-Content $stopped $memory.stopped -Encoding ASCII }
		$line = "$($step.do): $($step.why)"
		if ($line -ne $said) { Write-Line $line; $said = $line }
		@{
			at = [DateTime]::UtcNow.ToString('o'); do = $step.do; why = $step.why; stopped = $memory.stopped
			game = $see.game; listed = $see.listed; wanted = $see.wanted; lostLastHour = @($memory.lost).Count
		} | ConvertTo-Json | Set-Content (Join-Path $state 'status.json') -Encoding ASCII
		Start-Sleep -Seconds $Every
	}
} finally {
	Close-Game # without the watcher nobody would close it for a trade
	Write-Line 'the watcher ends'
	$one.ReleaseMutex()
}

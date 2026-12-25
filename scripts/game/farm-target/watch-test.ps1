# Tests of the farm target's watcher (titantf/titan#1950): its rules one by one, then watch.ps1 itself with stand-ins
# for Steam, TF2, the website and the game server. Writes Steam's registry values: for a throwaway runner only.
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/game/farm-target/watch-test.ps1
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'For a throwaway runner only.' }
. (Join-Path $PSScriptRoot 'rules.ps1')
$script:bad = 0
function Assert-That([string] $what, [bool] $ok, $got = '') {
	if ($ok) { Write-Host "ok    $what" } else { Write-Host "WRONG $what $got"; $script:bad++ }
}

# --- the rules -------------------------------------------------------------------------------------------------------
$good = @{ on = $true; wanted = $true; steam = $true; signedIn = $true; updating = $false; game = $false; listed = $false; free = 20 }
function Step($m, $now, [hashtable] $change = @{}) {
	$see = $good.Clone()
	foreach ($key in $change.Keys) { $see[$key] = $change[$key] }
	$step = Get-FarmStep $now $see $m
	"$($step.do): $($step.why)"
}
function Assert-Step($what, $m, $now, $change, $want) {
	$got = Step $m $now $change
	Assert-That $what ($got -eq $want) "got '$got', not '$want'"
}

$m = New-FarmMemory
Assert-Step 'off: nothing starts' $m 0 @{ on = $false } 'none: switched off'
Assert-Step 'off closes a game that runs' $m 1 @{ on = $false; game = $true } 'close: switched off'
Assert-Step 'not wanted: nothing starts' $m 2 @{ wanted = $false } 'none: not wanted'
Assert-Step 'no room: nothing starts' $m 3 @{ free = 7 } 'none: players need the slots'
Assert-Step 'no answer from the server: nothing starts' $m 4 @{ free = $null; listed = $null } 'none: no answer from the server'
Assert-Step 'wanted: it starts' $m 10 @{} 'start: wanted'
Assert-Step 'it starts once' $m 15 @{} 'none: starting'
Assert-Step 'it runs' $m 60 @{ game = $true } 'none: joining'
Assert-Step 'on the server' $m 90 @{ game = $true; listed = $true } 'none: running'
Assert-Step 'a map change is no fault' $m 900 @{ game = $true; listed = $null; free = $null } 'none: running'
Assert-Step 'a trade closes it at once' $m 905 @{ game = $true; listed = $true; wanted = $false } 'close: not wanted'
Assert-Step 'the trade goes on' $m 910 @{ wanted = $false } 'none: not wanted'
Assert-Step 'after the trade it starts again' $m 1030 @{} 'start: wanted'
Assert-That 'a trade is no fault' ($m.lost.Count -eq 0)

$m = New-FarmMemory
[void] (Step $m 0); [void] (Step $m 10 @{ game = $true; wanted = $false })
[void] (Step $m 20); [void] (Step $m 30 @{ game = $true; wanted = $false })
Assert-Step 'no third start in 10 minutes' $m 40 @{} 'none: twice in 10 minutes'
Assert-Step 'a third one later' $m 601 @{} 'start: wanted'

$m = New-FarmMemory
[void] (Step $m 0)
Assert-Step 'a no during the start' $m 5 @{ wanted = $false } 'none: not wanted'
Assert-Step 'closes the game when it shows up' $m 20 @{ wanted = $false; game = $true } 'close: not wanted'

$m = New-FarmMemory
[void] (Step $m 0); [void] (Step $m 100 @{ game = $true; listed = $true })
Assert-Step 'sent off for players' $m 400 @{ game = $true; free = 3 } 'none: joining'
Assert-Step 'it closes within a minute' $m 461 @{ game = $true; free = 3 } 'close: players need the slot'
Assert-Step 'it waits 10 minutes' $m 1060 @{} 'none: waiting'
Assert-Step 'then it starts' $m 1062 @{} 'start: wanted'
Assert-That 'a full server is no fault' ($m.lost.Count -eq 0)

$m = New-FarmMemory
[void] (Step $m 0)
Assert-Step 'an update takes its time' $m 3000 @{ updating = $true } 'none: updating'
$m = New-FarmMemory
[void] (Step $m 0)
Assert-Step 'someone else plays on the account' $m 301 @{} 'none: the game did not start'
Assert-Step 'it stays away 30 minutes' $m 2100 @{} 'none: waiting'
Assert-Step 'then it tries again' $m 2102 @{} 'start: wanted'

$m = New-FarmMemory
$got = ''
for ($now = 0; $now -lt 3600 -and -not $m.stopped; $now += 5) { $got = Step $m $now @{ game = $now % 10 -eq 5 -and $null -ne $m.launched } }
Assert-That 'a game that keeps ending: it gives up' ($m.stopped -eq 'the game ended, 5 times in an hour') "$got at $now"
Assert-Step 'and stays stopped' $m 99999 @{} "none: $($m.stopped)"
Assert-Step 'and closes what runs' $m 99999 @{ game = $true } "close: $($m.stopped)"

$m = New-FarmMemory
Assert-Step 'Steam just started' $m 0 @{ signedIn = $false } 'none: Steam starts'
Assert-Step 'Steam waits for a sign-in: it gives up' $m 121 @{ signedIn = $false } 'none: Steam waits for a sign-in'
Assert-Step 'also when the sign-in is back, until a person looks' $m 130 @{} 'none: Steam waits for a sign-in'

# --- the watcher itself ------------------------------------------------------------------------------------------------
Add-Type -TypeDefinition @'
using System; using System.IO; using System.Net; using System.Net.Sockets; using System.Text; using System.Threading;
public static class Stand {
	public static volatile string Body = "{\"wanted\": false}";
	public static volatile string Name = "Somebody";
	public static volatile int Status = 200;
	static void Run(ThreadStart work) { var t = new Thread(work); t.IsBackground = true; t.Start(); }
	public static void Start(int web, int game) {
		var site = new HttpListener(); site.Prefixes.Add("http://localhost:" + web + "/"); site.Start();
		Run(() => { while (true) {
			var c = site.GetContext(); var b = Encoding.UTF8.GetBytes(Body);
			c.Response.StatusCode = Status; c.Response.ContentType = "application/json";
			c.Response.OutputStream.Write(b, 0, b.Length); c.Response.Close();
		} });
		var udp = new UdpClient(new IPEndPoint(IPAddress.Loopback, game));
		Run(() => { while (true) {
			var from = new IPEndPoint(IPAddress.Any, 0); var q = udp.Receive(ref from); var m = new MemoryStream();
			var w = new BinaryWriter(m); w.Write(-1);
			int ask = q[4] == 0x54 ? 25 : 5; // where the number starts
			if (q.Length < ask + 4 || BitConverter.ToInt32(q, ask) != 77) { w.Write((byte)0x41); w.Write(77); }
			else if (q[4] == 0x54) {
				w.Write((byte)0x49); w.Write((byte)17); w.Write(Encoding.ASCII.GetBytes("Idle\0map\0tf\0Team Fortress\0"));
				w.Write((short)440); w.Write((byte)2); w.Write((byte)32); w.Write((byte)0);
			} else {
				w.Write((byte)0x44); w.Write((byte)2);
				foreach (var n in new[] { "Player", Name }) { w.Write((byte)0); w.Write(Encoding.UTF8.GetBytes(n + "\0")); w.Write(1); w.Write(1f); }
			}
			var a = m.ToArray(); udp.Send(a, a.Length, from);
		} });
	}
}
'@
$folder = Join-Path $env:RUNNER_TEMP 'farm'
$steam = Join-Path $env:RUNNER_TEMP 'steam'
New-Item -ItemType Directory -Force "$folder\state", "$steam\steamapps" | Out-Null
$sleep = 'System.Threading.Thread.Sleep(600000);'
Add-Type -OutputType ConsoleApplication -OutputAssembly "$steam\tf_win64.exe" -TypeDefinition "class G { static void Main() { $sleep } }"
Add-Type -OutputType ConsoleApplication -OutputAssembly "$steam\steam.exe" -TypeDefinition @"
class S { static void Main(string[] a) { string d = System.AppDomain.CurrentDomain.BaseDirectory;
	System.IO.File.WriteAllText(d + "args.txt", string.Join(" ", a)); System.Diagnostics.Process.Start(d + "tf_win64.exe"); $sleep } }
"@
Set-Content "$steam\steamapps\appmanifest_440.acf" "`"AppState`"`n{`n`t`"StateFlags`"`t`t`"4`"`n}"
New-Item -Force 'HKCU:\Software\Valve\Steam\ActiveProcess' | Out-Null
Set-ItemProperty 'HKCU:\Software\Valve\Steam' SteamPath $steam
Set-ItemProperty 'HKCU:\Software\Valve\Steam' SteamExe "$steam\steam.exe"
Set-ItemProperty 'HKCU:\Software\Valve\Steam\ActiveProcess' ActiveUser 1 -Type DWord
Set-Content "$folder\settings.json" '{ "server": "127.0.0.1:27099", "name": "Our Target" }'
[Stand]::Start(8123, 27099)

function Wait-For([string] $what, [int] $seconds, [scriptblock] $test) {
	$clock = [Diagnostics.Stopwatch]::StartNew()
	while ($clock.Elapsed.TotalSeconds -lt $seconds) {
		if (& $test) { Assert-That "$what ($([int] $clock.Elapsed.TotalSeconds) s)" $true; return }
		Start-Sleep -Milliseconds 300
	}
	Assert-That $what $false (Get-Content "$folder\state\watch.log" -Raw)
}
function Get-Status { try { Get-Content "$folder\state\status.json" -Raw | ConvertFrom-Json } catch { } }
function Test-Game { @(Get-Process tf_win64 -ErrorAction SilentlyContinue).Count -gt 0 }

$watcher = Start-Process powershell -PassThru -NoNewWindow -ArgumentList @(
	'-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "$PSScriptRoot\watch.ps1", '-Folder', $folder, '-Url', 'http://localhost:8123/', '-Every', '1')
try {
	[Stand]::Body = '{"wanted": true}'
	Wait-For 'without the switch it stays off' 20 { (Get-Status).why -eq 'switched off' }
	Assert-That 'no game without the switch' (-not (Test-Game))
	[Stand]::Body = '{"wanted": "true"}'
	Set-Content "$folder\ON" ''
	Wait-For 'a text is not a yes' 25 { (Get-Status).why -eq 'not wanted' }
	[Stand]::Name = 'Our Target'
	[Stand]::Body = '{"wanted": true}'
	Wait-For 'a yes starts the game' 40 { Test-Game }
	$sent = Get-Content "$steam\args.txt" -Raw
	Assert-That 'through Steam, to the server' ($sent -match '^-applaunch 440 .*\+connect 127\.0\.0\.1:27099\s*$') $sent
	Wait-For 'it finds the account on the server' 45 { (Get-Status).listed -eq $true -and (Get-Status).why -eq 'running' }
	[Stand]::Body = '{"wanted": false}'
	Wait-For 'a no closes the game' 15 { -not (Test-Game) }
	[Stand]::Body = '{"wanted": true}'
	Wait-For 'a yes starts it again' 20 { Test-Game }
	[Stand]::Status = 500
	Wait-For 'no answer from the website closes the game' 35 { -not (Test-Game) }
	Assert-That 'no name and no address in the files' (-not (Select-String -Quiet 'Our Target|127\.0\.0\.1' "$folder\state\watch.log", "$folder\state\status.json"))
	Set-Content "$folder\state\STOPPED" 'test'
	Wait-For 'STOPPED stops it' 15 { (Get-Status).stopped }
	Assert-That 'the watcher still runs' (-not $watcher.HasExited)
	$there = (Get-ChildItem $folder | Sort-Object Name).Name -join ' '
	Assert-That 'it writes only in state' ($there -eq 'ON settings.json state') $there
} finally {
	Get-Content "$folder\state\watch.log"
	Stop-Process -Id $watcher.Id -Force -ErrorAction SilentlyContinue
	Get-Process steam, tf_win64 -ErrorAction SilentlyContinue | Stop-Process -Force
}
if ($script:bad) { throw "$($script:bad) wrong" }
Write-Host 'All right.'

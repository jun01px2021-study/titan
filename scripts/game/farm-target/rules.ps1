# What the watcher of the farm target does next (titantf/titan#1950). Decides only, touches nothing: watch.ps1 looks and
# acts, watch-test.ps1 tests both. Times are seconds.
#
# $See: on, wanted, steam, signedIn, updating, game ($true/$false), listed ($true, $false or $null: no answer from the
# game server), free (free slots, or $null).

function New-FarmMemory {
	@{
		starts = @()      # when the game was started
		lost = @()        # when it was gone, or not on the server, without a reason of ours
		launched = $null  # started and not seen yet
		running = $null   # seen since
		away = $null      # not on the server since
		signedOut = $null # Steam waits for a sign-in since
		wait = 0          # no start before
		stopped = ''      # why it gave up: only a person starts it again
	}
}

function Get-FarmStep([double] $Now, [hashtable] $See, [hashtable] $Memory, [int] $MinFree = 8) {
	$m = $Memory
	$step = { param($do, $why) @{ do = $do; why = $why } }
	# Closes the game when it runs. A launch that is still under way ends too: it is closed when it shows up.
	$end = {
		param($why)
		$m.launched = $m.running = $m.away = $null
		& $step $(if ($See.game) { 'close' } else { 'none' }) $why
	}
	$giveUp = { param($why) $m.stopped = $why; & $end $why }
	# True when that was once too often.
	$lose = {
		param($pause)
		$m.lost = @(@($m.lost) + $Now | Where-Object { $_ -gt $Now - 3600 })
		$m.launched = $m.running = $m.away = $null
		$m.wait = $Now + $pause
		$m.lost.Count -ge 5
	}

	if ($m.stopped) { return & $end $m.stopped }
	if (-not $See.on) { $m.signedOut = $null; return & $end 'switched off' }
	# Trading comes first: also before the reasons below, which take their time.
	if (-not $See.wanted) { return & $end 'not wanted' }

	if ($See.steam -and -not $See.signedIn) {
		if ($null -eq $m.signedOut) { $m.signedOut = $Now }
		if ($Now - $m.signedOut -ge 120) { return & $giveUp 'Steam waits for a sign-in' }
		return & $step 'none' 'Steam starts'
	}
	$m.signedOut = $null

	if ($See.game) {
		$m.launched = $null
		if ($null -eq $m.running) { $m.running = $Now }
		# No answer from the server is a map change or a restart: the game joins again by itself.
		if ($See.listed -ne $false) { $m.away = $null; return & $step 'none' 'running' }
		if ($null -eq $m.away) { $m.away = $Now }
		# Quick, as the website takes a game that no server knows for somebody else's after 3 minutes.
		if ($Now - $m.running -lt 300 -or $Now - $m.away -lt 60) { return & $step 'none' 'joining' }
		# The server sends it off when players need the slot. That is no fault, so it does not count.
		$full = $null -ne $See.free -and $See.free -lt $MinFree
		if ($full) { $m.wait = $Now + 600; return & $end 'players need the slot' }
		if (& $lose 600) { return & $giveUp 'not on the server, 5 times in an hour' }
		return & $step 'close' 'not on the server'
	}

	if ($null -ne $m.running) {
		if (& $lose 300) { return & $giveUp 'the game ended, 5 times in an hour' }
		return & $step 'none' 'the game ended'
	}
	if ($null -ne $m.launched) {
		if ($See.updating -and $Now - $m.launched -lt 7200) { return & $step 'none' 'updating' }
		if ($Now - $m.launched -lt 300) { return & $step 'none' 'starting' }
		# Most likely someone plays on the account elsewhere, and Steam asks what to do. Nobody answers it.
		if (& $lose 1800) { return & $giveUp 'the game does not start' }
		return & $step 'none' 'the game did not start'
	}
	if ($Now -lt $m.wait) { return & $step 'none' 'waiting' }
	if ($null -eq $See.free) { return & $step 'none' 'no answer from the server' }
	if ($See.free -lt $MinFree) { return & $step 'none' 'players need the slots' }
	$m.starts = @(@($m.starts) | Where-Object { $_ -gt $Now - 600 })
	if ($m.starts.Count -ge 2) { return & $step 'none' 'twice in 10 minutes' }
	$m.starts += $Now
	$m.launched = $Now
	& $step 'start' 'wanted'
}

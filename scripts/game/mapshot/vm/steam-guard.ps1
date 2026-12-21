# The Steam Guard code of a mobile authenticator from its shared secret
# (RFC 6238 TOTP, 30 s, HMAC-SHA1, Steam's 26-letter alphabet, 5 letters).
function Get-SteamGuardCode([string]$Secret, [int64]$Now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) {
	$key = [Convert]::FromBase64String($Secret.Trim())
	$counter = [BitConverter]::GetBytes([int64][math]::Floor($Now / 30))
	[Array]::Reverse($counter)
	$hmac = New-Object Security.Cryptography.HMACSHA1 (, $key)
	$hash = $hmac.ComputeHash($counter)
	$o = $hash[19] -band 0x0f
	[int64]$full = (([int64]$hash[$o] -band 0x7f) -shl 24) -bor ([int64]$hash[$o + 1] -shl 16) -bor ([int64]$hash[$o + 2] -shl 8) -bor [int64]$hash[$o + 3]
	$alphabet = "23456789BCDFGHJKMNPQRTVWXY"
	$code = ""
	for ($i = 0; $i -lt 5; $i++) {
		$code += $alphabet[[int]($full % 26)]
		$full = [math]::Floor($full / 26)
	}
	$code
}

# Prepares a throwaway Windows capture VM for the map capture rig
# (scripts/game/mapshot, titantf/titan#969). Run it over ssh as the VM's
# admin; it is safe to run again. It installs Git for Windows (bash for the
# plugin compiler), Bun, sharp, steamcmd and the Steam client, and fetches
# the TF2 dedicated server (anonymous). It signs nothing in: steam-login.ps1
# does that with the Steam bot account. Nothing here is for a player's PC.
#
#   ssh <admin>@<vm> powershell -NoProfile -File C:\rig\src\scripts\game\mapshot\vm\setup.ps1
param([string]$Bun = "1.4.5")
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Rig = "C:\rig"
New-Item -ItemType Directory -Force "$Rig\dl" | Out-Null

function Get-Download([string]$Url, [string]$Out) {
	if (-not (Test-Path $Out)) {
		Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile "$Out.part"
		Move-Item "$Out.part" $Out
	}
}

# The OS disk is bigger than the image's partition: use all of it.
$max = (Get-PartitionSupportedSize -DriveLetter C).SizeMax
if ((Get-Partition -DriveLetter C).Size -lt ($max - 100MB)) {
	Resize-Partition -DriveLetter C -Size $max
}

# Git for Windows: game/scripts/compile.sh runs in its bash.
if (-not (Test-Path "C:\Program Files\Git\bin\bash.exe")) {
	$rel = Invoke-RestMethod -UseBasicParsing "https://api.github.com/repos/git-for-windows/git/releases/latest"
	$asset = $rel.assets | Where-Object { $_.name -match "^Git-[0-9.]+-64-bit\.exe$" } | Select-Object -First 1
	Get-Download $asset.browser_download_url "$Rig\dl\git.exe"
	Start-Process "$Rig\dl\git.exe" -ArgumentList "/VERYSILENT", "/NORESTART", "/NOCANCEL", "/SP-", "/SUPPRESSMSGBOXES" -Wait
}

# Bun, the version the repo pins.
if (-not (Test-Path "$Rig\bun\bun.exe")) {
	Get-Download "https://github.com/oven-sh/bun/releases/download/bun-v$Bun/bun-windows-x64.zip" "$Rig\dl\bun.zip"
	Expand-Archive -Force "$Rig\dl\bun.zip" "$Rig\dl\bun"
	New-Item -ItemType Directory -Force "$Rig\bun" | Out-Null
	Copy-Item "$Rig\dl\bun\bun-windows-x64\bun.exe" "$Rig\bun\bun.exe"
}

# sharp for the WebP encoder (webp.ts reads MAPSHOT_SHARP).
if (-not (Test-Path "$Rig\sharp\node_modules\sharp\package.json")) {
	New-Item -ItemType Directory -Force "$Rig\sharp" | Out-Null
	Set-Content "$Rig\sharp\package.json" '{"name":"rig-sharp","private":true}'
	Push-Location "$Rig\sharp"
	& "$Rig\bun\bun.exe" add sharp@0.34 | Out-Null
	Pop-Location
}

# steamcmd, and the TF2 dedicated server (anonymous, no account).
if (-not (Test-Path "$Rig\steamcmd\steamcmd.exe")) {
	Get-Download "https://steamcdn-a.akamaihd.net/client/installer/steamcmd.zip" "$Rig\dl\steamcmd.zip"
	Expand-Archive -Force "$Rig\dl\steamcmd.zip" "$Rig\steamcmd"
}
if (-not (Test-Path "$Rig\tf2ds\srcds.exe")) {
	& "$Rig\steamcmd\steamcmd.exe" +force_install_dir "$Rig\tf2ds" +login anonymous +app_update 232250 validate +quit | Out-File "$Rig\steamcmd-tf2ds.log"
}

# The Steam client (the TF2 client needs it running and signed in).
$steam = "${env:ProgramFiles(x86)}\Steam\steam.exe"
if (-not (Test-Path $steam)) {
	Get-Download "https://cdn.cloudflare.steamstatic.com/client/installer/SteamSetup.exe" "$Rig\dl\SteamSetup.exe"
	Start-Process "$Rig\dl\SteamSetup.exe" -ArgumentList "/S" -Wait
}

# The repo, shallow (only committed files travel).
if (-not (Test-Path "$Rig\src\.git")) {
	& "C:\Program Files\Git\cmd\git.exe" clone -q --depth 1 https://github.com/titantf/titan "$Rig\src"
}

[pscustomobject]@{
	bash = Test-Path "C:\Program Files\Git\bin\bash.exe"
	bun = (& "$Rig\bun\bun.exe" --version)
	sharp = Test-Path "$Rig\sharp\node_modules\sharp\package.json"
	srcds = Test-Path "$Rig\tf2ds\srcds.exe"
	steam = Test-Path $steam
	freeGB = [math]::Round((Get-PSDrive C).Free / 1GB)
} | Format-List

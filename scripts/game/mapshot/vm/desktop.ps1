# Gives the capture VM a desktop for the TF2 client: the admin signs in at
# boot (Sysinternals Autologon keeps the password as an LSA secret, made here
# at random and never shown), the screen never locks or sleeps, and Server
# Manager stays closed. Reboots when it changed anything; run it again after.
# The rig then runs in that desktop through run-in-desktop.ps1, since a
# program started from ssh has no screen to draw on.
#
#   ssh <admin>@<vm> powershell -NoProfile -File C:\rig\src\scripts\game\mapshot\vm\desktop.ps1
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$Rig = "C:\rig"
$user = $env:USERNAME
$winlogon = "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon"

powercfg /change monitor-timeout-ac 0
powercfg /change standby-timeout-ac 0
New-Item -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Personalization" -Force | Out-Null
Set-ItemProperty "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Personalization" -Name NoLockScreen -Value 1 -Type DWord
Set-ItemProperty "HKCU:\Control Panel\Desktop" -Name ScreenSaveActive -Value "0"
Get-ScheduledTask -TaskName ServerManager -ErrorAction SilentlyContinue | Disable-ScheduledTask | Out-Null

$on = (Get-ItemProperty $winlogon -Name AutoAdminLogon -ErrorAction SilentlyContinue).AutoAdminLogon
$who = (Get-ItemProperty $winlogon -Name DefaultUserName -ErrorAction SilentlyContinue).DefaultUserName
if ($on -eq "1" -and $who -eq $user) {
	"desktop: $user already signs in at boot"
	exit 0
}
$tool = "$Rig\dl\Autologon64.exe"
if (-not (Test-Path $tool)) {
	Invoke-WebRequest -UseBasicParsing "https://download.sysinternals.com/files/AutoLogon.zip" -OutFile "$Rig\dl\AutoLogon.zip"
	Expand-Archive -Force "$Rig\dl\AutoLogon.zip" "$Rig\dl"
}
# A new random password for this throwaway admin; it lives only in the LSA secret.
$bytes = New-Object byte[] 24
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$pw = "Rg1!" + ([Convert]::ToBase64String($bytes) -replace "[+/=]", "x")
$account = [ADSI]"WinNT://./$user,user"
$account.SetPassword($pw)
Start-Process $tool -ArgumentList $user, ".", $pw, "/accepteula" -Wait -WindowStyle Hidden
Remove-Variable pw
"desktop: $user signs in at boot; rebooting"
shutdown.exe /r /t 5 /f

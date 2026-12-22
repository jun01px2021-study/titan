# Signs the capture VM's Steam in with a Steam account of the rig's own and
# fetches the TF2 client, for the map capture rig (titantf/titan#969). Never
# the owner's account or one that another titan service uses. The rig has no
# account of its own yet, so this script stops at once; take the stop out when
# it has one. Reads three lines on stdin: account name, password and that
# account's Steam Guard shared secret (base64). They never go on a
# command line or into a log: this script hands them through a named pipe to
# steam-desktop.ps1, which runs inside the signed-in desktop (desktop.ps1).
#
#   (name; password; shared secret) | ssh <admin>@<vm> powershell -NoProfile -File C:\rig\src\scripts\game\mapshot\vm\steam-login.ps1
$ErrorActionPreference = "Stop"
throw "steam-login: switched off, the capture rig has no Steam account of its own yet"
$Vm = "C:\rig\src\scripts\game\mapshot\vm"

$user = [Console]::In.ReadLine()
$pass = [Console]::In.ReadLine()
$secret = [Console]::In.ReadLine()
if (-not ($user -and $pass -and $secret)) {
  throw "steam-login: give the account name, password and shared secret on three lines"
}

& "$Vm\run-in-desktop.ps1" -Name steam -Command "powershell -NoProfile -ExecutionPolicy Bypass -File `"$Vm\steam-desktop.ps1`""
$pipe = New-Object IO.Pipes.NamedPipeClientStream(".", "rig-steam", [IO.Pipes.PipeDirection]::Out)
$pipe.Connect(120000)
$writer = New-Object IO.StreamWriter($pipe)
$writer.WriteLine($user)
$writer.WriteLine($pass)
$writer.WriteLine($secret)
$writer.Flush()
$pipe.Dispose()
Remove-Variable pass, secret
"steam-login: handed over; follow C:\rig\logs\steam.log"

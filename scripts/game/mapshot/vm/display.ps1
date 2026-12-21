# Sets the capture VM's desktop to the rig's picture size (run it in the
# desktop through run-in-desktop.ps1). Lists the modes the adapter offers
# when the size is not one of them.
param([int]$Width = 1920, [int]$Height = 1080)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class RigDisplay {
	[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
	public struct DEVMODE {
		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
		public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
		public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
		public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
		public short dmLogPixels;
		public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency;
		public int dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight;
	}
	[DllImport("user32.dll")] public static extern bool EnumDisplaySettings(string name, int mode, ref DEVMODE dm);
	[DllImport("user32.dll")] public static extern int ChangeDisplaySettings(ref DEVMODE dm, int flags);
}
"@
$dm = New-Object RigDisplay+DEVMODE
$dm.dmSize = [Runtime.InteropServices.Marshal]::SizeOf($dm)
$modes = @()
for ($i = 0; [RigDisplay]::EnumDisplaySettings($null, $i, [ref]$dm); $i++) { $modes += "$($dm.dmPelsWidth)x$($dm.dmPelsHeight)" }
$dm = New-Object RigDisplay+DEVMODE
$dm.dmSize = [Runtime.InteropServices.Marshal]::SizeOf($dm)
[void][RigDisplay]::EnumDisplaySettings($null, -1, [ref]$dm)
$dm.dmPelsWidth = $Width
$dm.dmPelsHeight = $Height
$dm.dmFields = 0x80000 -bor 0x100000
$result = [RigDisplay]::ChangeDisplaySettings([ref]$dm, 1)
"display: change to ${Width}x${Height} answered $result (0 = done)"
"display: modes " + (($modes | Select-Object -Unique) -join " ")

# What push-proof-windows.mjs (#1532) asks of Windows itself. Windows
# PowerShell 5.1 only: PowerShell 7 can't load Windows' own classes.
#   prepare                  notifications on, for a minute on the screen; prints
#                            what the clock's corner says of them; every open
#                            window out of the way of the pictures
#   credential               the launcher's sign-in, from $env:PROOF_CREDENTIAL
#   minimize | minimized     the launcher's window; prints True or False
#   toasts <app id> <title>  how many of its notifications Windows has
#   click <title>            the notification, with the real mouse
#   clear <app id>           takes its notifications away, closes the centre
#   shot <file>              a picture of the whole screen
param([Parameter(Mandatory)][string]$Do, [string]$First, [string]$Second)
$ErrorActionPreference = 'Stop'
$LauncherFile = Join-Path $env:TEMP 'push-proof-launcher.txt'

Add-Type @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
public static class Proof {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct Credential {
    public uint Flags, Type;
    public string TargetName, Comment;
    public long LastWritten;
    public uint BlobSize;
    public IntPtr Blob;
    public uint Persist, AttributeCount;
    public IntPtr Attributes;
    public string TargetAlias, UserName;
  }
  [DllImport("advapi32.dll", EntryPoint = "CredWriteW", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredWrite(ref Credential credential, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int how);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint action, uint value, IntPtr data, uint flags);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint what, int x, int y, uint data, UIntPtr extra);
  [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint what, UIntPtr extra);

  // How long Windows leaves a notification on the screen.
  public static bool Keep(int seconds) { return SystemParametersInfo(0x2017, 0, (IntPtr)seconds, 3); }

  // The launcher's keyring: a generic credential, its text in UTF-16.
  public static void Save(string target, string user, string secret) {
    byte[] bytes = Encoding.Unicode.GetBytes(secret);
    IntPtr blob = Marshal.AllocHGlobal(bytes.Length);
    Marshal.Copy(bytes, 0, blob, bytes.Length);
    Credential credential = new Credential {
      Type = 1, TargetName = target, UserName = user, Comment = "", TargetAlias = "",
      Blob = blob, BlobSize = (uint)bytes.Length, Persist = 3
    };
    if (!CredWrite(ref credential, 0)) throw new Win32Exception(Marshal.GetLastWin32Error());
  }

  public static void Click(int x, int y) {
    SetCursorPos(x, y);
    System.Threading.Thread.Sleep(400);
    mouse_event(2, 0, 0, 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(80);
    mouse_event(4, 0, 0, 0, UIntPtr.Zero);
  }

  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string kind, string title);

  public static void Escape() {
    keybd_event(0x1B, 0, 0, UIntPtr.Zero);
    keybd_event(0x1B, 0, 2, UIntPtr.Zero);
  }

  // Win+N: the notification centre.
  public static void OpenCentre() {
    keybd_event(0x5B, 0, 0, UIntPtr.Zero);
    keybd_event(0x4E, 0, 0, UIntPtr.Zero);
    keybd_event(0x4E, 0, 2, UIntPtr.Zero);
    keybd_event(0x5B, 0, 2, UIntPtr.Zero);
  }
}
'@

function Get-LauncherWindow {
  $app = Get-Process titan-desktop | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
  if (-not $app) { throw 'the launcher has no window' }
  $app.MainWindowHandle
}

# The windows of Windows itself: a page can have the same words. The
# notification centre is asked for by name too, as it is not always in the list.
function Get-ShellWindow {
  $element = [Windows.Automation.AutomationElement]
  foreach ($window in $element::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition)) {
    try {
      $process = (Get-Process -Id $window.Current.ProcessId).ProcessName
      if ($process -in 'ShellExperienceHost', 'ShellHost', 'explorer') { $window }
    } catch {
      # A window that closed while it was read.
      continue
    }
  }
  $centre = [Proof]::FindWindow('Windows.UI.Core.CoreWindow', 'Notification Center')
  if ($centre -ne [IntPtr]::Zero) { $element::FromHandle($centre) }
}

# Every named thing in a window, also what screen readers skip.
function Get-Named($window) {
  $element = [Windows.Automation.AutomationElement]
  $cache = [Windows.Automation.CacheRequest]::new()
  $cache.TreeFilter = [Windows.Automation.Automation]::RawViewCondition
  $cache.Add($element::NameProperty)
  $cache.Add($element::BoundingRectangleProperty)
  $cache.Add($element::IsOffscreenProperty)
  $active = $cache.Activate()
  try {
    foreach ($item in $window.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)) {
      if ($item.Cached.Name) { $item.Cached }
    }
  } finally {
    $active.Dispose()
  }
}

# The smallest thing with the title in its name. With the centre open, what
# Windows calls off the screen counts too: it says so of things that show.
function Find-Toast([string]$title, [bool]$centreOpen) {
  $hits = foreach ($window in Get-ShellWindow) {
    try {
      Get-Named $window | Where-Object {
        $_.Name.Contains($title) -and -not $_.BoundingRectangle.IsEmpty -and $_.BoundingRectangle.Width -gt 0 -and
        ($centreOpen -or -not $_.IsOffscreen)
      }
    } catch {
      continue
    }
  }
  $hits | ForEach-Object BoundingRectangle | Sort-Object { $_.Width * $_.Height } | Select-Object -First 1
}

# The bell next to the clock: its name says when "Do not disturb" is on.
function Get-Bell {
  $bar = [Proof]::FindWindow('Shell_TrayWnd', $null)
  Get-Named ([Windows.Automation.AutomationElement]::FromHandle($bar)) |
    Where-Object Name -Match 'notification' | Select-Object -First 1 -ExpandProperty Name
}

# What was there instead, for the log of a run that failed.
function Write-Shell {
  foreach ($window in Get-ShellWindow) {
    try {
      $names = @(Get-Named $window | ForEach-Object Name | Select-Object -Unique -First 40) -join ' | '
      [Console]::Error.WriteLine("window '$($window.Current.Name)' $($window.Current.ClassName): $names")
    } catch {
      [Console]::Error.WriteLine("a window can't be read: $_")
    }
  }
}

switch ($Do) {
  'prepare' {
    $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\PushNotifications'
    # Not -Force on a key that is there: it deletes and makes it anew, which fails.
    if (-not (Test-Path $key)) { New-Item -Force $key | Out-Null }
    Set-ItemProperty $key ToastEnabled 1 -Type DWord
    [void][Proof]::Keep(60)
    # A build machine starts with "Do not disturb" on, which hides every banner.
    # The switch is the button at the top right of the notification centre.
    Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase, System.Windows.Forms
    $bell = Get-Bell
    if ($bell -match 'disturb') {
      [Proof]::OpenCentre()
      Start-Sleep 4
      [Proof]::Click([Windows.Forms.Screen]::PrimaryScreen.Bounds.Width - 112, 33)
      Start-Sleep 2
      [Proof]::Escape()
      Start-Sleep 2
      $bell = Get-Bell
    }
    (New-Object -ComObject Shell.Application).MinimizeAll()
    $bell
  }
  'credential' {
    [Proof]::Save('session.tf.titan.desktop', 'session', $env:PROOF_CREDENTIAL)
  }
  'minimize' {
    $window = Get-LauncherWindow
    # The same window later: minimized, Windows may name another one.
    Set-Content $LauncherFile $window.ToInt64()
    [void][Proof]::ShowWindow($window, 6)
    Start-Sleep 2
    [Proof]::IsIconic($window)
  }
  'minimized' {
    [Proof]::IsIconic([IntPtr][long](Get-Content $LauncherFile))
  }
  'toasts' {
    [void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
    [void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom, ContentType = WindowsRuntime]
    $all = [Windows.UI.Notifications.ToastNotificationManager]::History.GetHistory($First)
    @($all | Where-Object { $_.Content.GetXml() -like "*$Second*" }).Count
  }
  'click' {
    Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase
    $where = 'on the screen'
    $place = Find-Toast $First $false
    if (-not $place) {
      # A banner that can't be read: it still has a window, at the bottom right.
      $banner = [Proof]::FindWindow('Windows.UI.Core.CoreWindow', 'New notification')
      if ($banner -ne [IntPtr]::Zero) {
        $area = [Windows.Automation.AutomationElement]::FromHandle($banner).Current.BoundingRectangle
        if (-not $area.IsEmpty -and $area.Height -gt 80) {
          $where = 'its banner on the screen'
          $place = [Windows.Rect]::new($area.X + $area.Width / 2, $area.Bottom - 70, 2, 2)
        }
      }
    }
    if (-not $place) {
      $where = 'in the notification centre'
      [Proof]::OpenCentre()
      for ($try = 0; $try -lt 10 -and -not $place; $try++) {
        Start-Sleep 1
        $place = Find-Toast $First $true
      }
    }
    if (-not $place) {
      # The build machine shows the open centre, but doesn't let it be read.
      # Its newest notification is the first card, at the top right. A click
      # beside it opens no thread, and the run says so.
      Write-Shell
      Add-Type -AssemblyName System.Windows.Forms
      $where = 'the first one in the notification centre'
      $right = [Windows.Forms.Screen]::PrimaryScreen.Bounds.Width
      $place = [Windows.Rect]::new($right - 260, 260, 160, 36)
    }
    [Proof]::Click([int]($place.X + $place.Width / 2), [int]($place.Y + $place.Height / 2))
    $where
  }
  'clear' {
    [void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
    [Windows.UI.Notifications.ToastNotificationManager]::History.Clear($First)
    [Proof]::Escape()
  }
  'shot' {
    Add-Type -AssemblyName System.Drawing, System.Windows.Forms
    $size = [Windows.Forms.Screen]::PrimaryScreen.Bounds.Size
    $image = [Drawing.Bitmap]::new($size.Width, $size.Height)
    [Drawing.Graphics]::FromImage($image).CopyFromScreen(0, 0, 0, 0, $size)
    $image.Save($First)
  }
  default { throw "unknown: $Do" }
}

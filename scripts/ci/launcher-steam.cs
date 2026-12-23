// A stand-in for steam.exe on a throwaway test machine (#1457): it writes down
// what it is asked and, while C:\Steam\starts exists, notes three seconds later
// that TF2 is running, as Steam does. No game and no account.
using System;
using System.IO;
using System.Threading;
using Microsoft.Win32;

static class StandIn
{
    static void Main(string[] args)
    {
        string folder = AppDomain.CurrentDomain.BaseDirectory;
        File.AppendAllText(Path.Combine(folder, "asked.log"), string.Join(" ", args) + "\n");
        if (!File.Exists(Path.Combine(folder, "starts"))) return;
        Thread.Sleep(3000);
        Registry.SetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "RunningAppID", 440, RegistryValueKind.DWord);
        Registry.SetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam\Apps\440", "Running", 1, RegistryValueKind.DWord);
    }
}

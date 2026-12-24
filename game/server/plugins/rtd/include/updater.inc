// What RTD uses of the Updater plugin, titantf/titan#1813.
// RTD builds without this file too, but then sm_rtd2_autoupdate, sm_rtd2_reloadupdate and sm_updatertd are gone.
// Updater itself stays off on titan servers; the natives are optional.
#if defined _updater_included
  #endinput
#endif
#define _updater_included

native void Updater_AddPlugin(const char[] url);
native bool Updater_ForceUpdate();

forward Action Updater_OnPluginChecking();
forward int Updater_OnPluginUpdated();

stock void ReloadPlugin(Handle plugin = INVALID_HANDLE)
{
	char file[PLATFORM_MAX_PATH];
	GetPluginFilename(plugin, file, sizeof(file));
	ServerCommand("sm plugins reload %s", file);
}

public SharedPlugin __pl_updater =
{
	name = "updater",
	file = "updater.smx",
	required = 0,
};

public void __pl_updater_SetNTVOptional()
{
	MarkNativeAsOptional("Updater_AddPlugin");
	MarkNativeAsOptional("Updater_ForceUpdate");
}

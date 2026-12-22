// Sandbox: no Updater (titantf/titan#970).
//
// TF2Sandbox-AIO, the Sandbox plugin behind /build, /sandbox and the build menu, is an old titan build
// (server archive, not this repo) that includes updater.inc with REQUIRE_PLUGIN: SourceMod refuses to
// load it without a plugin that registers the library "updater" ("Could not find required plugin
// "updater""), so /build did nothing on every gm_ map. Its own Updater calls were already commented
// out. The Updater plugin stays off our servers (it downloads and runs code, game/server/README.md).
//
// This plugin only answers that requirement: it registers the library "updater" and Updater's three
// natives as no-ops. It downloads, checks and reloads nothing. It sits in plugins/disabled/ and
// runs only on Sandbox maps: map-cfg/sandbox/gm_.cfg loads it before TF2Sandbox-AIO and
// unload_gamemodes.cfg unloads it after. Built by game/server/setup.sh with TITAN_GAMEMODES=1.

#include <sourcemod>
#include <titan/version>

#pragma semicolon 1
#pragma newdecls required

public Plugin myinfo = {
	name = "Sandbox: no Updater",
	author = "titan.tf",
	description = "Lets TF2Sandbox-AIO load without the Updater plugin; updates nothing",
	version = TITAN_VERSION,
	url = "https://github.com/titantf/titan"
};

public APLRes AskPluginLoad2(Handle myself, bool late, char[] error, int err_max)
{
	RegPluginLibrary("updater");
	CreateNative("Updater_AddPlugin", Native_Nothing);
	CreateNative("Updater_RemovePlugin", Native_Nothing);
	CreateNative("Updater_ForceUpdate", Native_Nothing);   // bool: false, no update started
	return APLRes_Success;
}

public any Native_Nothing(Handle plugin, int numParams)
{
	return 0;
}

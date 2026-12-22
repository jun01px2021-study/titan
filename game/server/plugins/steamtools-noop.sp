// Portal gun: no SteamTools (titantf/titan#593).
//
// portalmod_gun, the portal gun of the trade_ and ach_ maps, is an old build from the server archive (not
// this repo). It marks SteamTools as optional and calls Steam_SetGameDescription when the map's configs
// run. SteamTools is not on our servers (it has no current build), so that call stopped the plugin with
// "Native is not bound" on every one of those maps (81 in the #708 map sweep).
//
// This plugin only gives that one native a body: it changes nothing and returns true. The game description
// stays titan's. It sits in plugins/disabled/ and runs only where the portal gun does: map-cfg/chill/
// trade_.cfg loads it before portalmod_gun and unload_gamemodes.cfg unloads it after. Built by
// game/server/setup-addons.sh with TITAN_GAMEMODES=1 on x1000.

#include <sourcemod>
#include <titan/version>

#pragma semicolon 1
#pragma newdecls required

public Plugin myinfo = {
	name = "Portal gun: no SteamTools",
	author = "titan.tf",
	description = "Lets portalmod_gun run without SteamTools; sets no game description",
	version = TITAN_VERSION,
	url = "https://github.com/titantf/titan"
};

public APLRes AskPluginLoad2(Handle myself, bool late, char[] error, int err_max)
{
	CreateNative("Steam_SetGameDescription", Native_SetGameDescription);
	return APLRes_Success;
}

public any Native_SetGameDescription(Handle plugin, int numParams)
{
	return true;
}

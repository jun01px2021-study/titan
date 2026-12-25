// titan-farm: Titan Farm in game (`!farm`). The website's server owns every
// rule (packages/game-contract/src/domains/farm.ts, apps/server/src/services/farm):
// this plugin reads the farm with `GET /players/<id>/farm` (once after the
// player loads, then behind the menu), keeps it per player, shows it in a menu
// and relays the player's choice as `farm.water`, `farm.harvest` or
// `farm.plant`. Each result carries the new farm, so the menu redraws from the
// server's answer. Found seeds from play time arrive as the `farm.seedFound`
// notice. No SQL: drips come from the server clock (aged locally for display).
// The farm is no game of chance, so `!farm` never asks for 18+ (#1753).
//
// Modules (titan-farm/*.sp): globals, menu (status menu and seed picker),
// actions (events and their results).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <ripext>
#include <titan/api>
#include <titan/version>
#include <titan/common/chat>
#include <titan/common/loading>
#include <titan/common/format>
#include <titan/common/time>
#include <titan/events/farm>
#include <titan/perf>

#include "titan-farm/globals.sp"
#include "titan-farm/menu.sp"
#include "titan-farm/actions.sp"

public Plugin myinfo =
{
	name = "Titan Farm",
	author = "Titan",
	description = "Titan Farm menu: drips, water, harvest and plant (server-authoritative)",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	RegConsoleCmd("sm_farm", Command_Farm, "Open your Titan Farm: water, harvest and plant");
	g_bApi = LibraryExists(TITAN_API_LIBRARY);
	for (int i = 1; i <= MaxClients; i++)
	{
		Farm_ResetClient(i);
	}
	LogMessage("titan-farm: menu sweep, harvest all, plant one seed after the other");
}

public void OnLibraryAdded(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
	{
		g_bApi = true;
	}
}

public void OnLibraryRemoved(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
	{
		g_bApi = false;
	}
}

public void OnClientDisconnect(int client)
{
	Farm_ResetClient(client);
	Actions_ResetClient(client);
}

public void TitanAPI_OnPlayerLoaded(int client, bool fromCache)
{
	// Read the farm once, spread over a few seconds so a map change full of
	// players does not read every farm in the same frame; `!farm` then opens from memory.
	if (!fromCache && Farm_IsHuman(client) && !Farm_HasView(client))
	{
		CreateTimer(GetRandomFloat(1.0, 10.0), Timer_FarmPrefetch, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Timer_FarmPrefetch(Handle timer, any userId)
{
	int client = GetClientOfUserId(userId);
	if (Farm_IsHuman(client) && !Farm_HasView(client))
	{
		Menu_Fetch(client, false);
	}
	return Plugin_Stop;
}

public Action Command_Farm(int client, int args)
{
	if (Farm_IsHuman(client))
	{
		if (!g_Opened[client])
		{
			g_Opened[client] = true;
			LogMessage("[farm] #%d opened Titan Farm", GetClientUserId(client));
		}
		Menu_Load(client); // logs "farm cache" or, on the first open, "farm api"
	}
	return Plugin_Handled;
}

public void TitanAPI_OnNotice(int client, const char[] kind, JSONObject data)
{
	// The notice comes back from the API later: the player may have left by then (#884).
	if (client <= 0 || !IsClientInGame(client) || data == null || !StrEqual(kind, FARM_NOTICE_SEED_FOUND))
	{
		return;
	}
	char name[FARM_NAME_LEN], cropId[FARM_ID_LEN];
	data.GetString("cropName", name, sizeof(name));
	data.GetString("cropId", cropId, sizeof(cropId));
	TitanAPI_SanitizeRemoteText(name, sizeof(name));
	Farm_SeedFound(client, cropId);
	Titan_PrintPlain(client, "You found a %s%s%s seed while playing! Plant it with %s!farm%s.",
		FARM_COLOR_SEED, name, TITAN_COLOR_DEFAULT, TITAN_COLOR_GOLD, TITAN_COLOR_DEFAULT);
}

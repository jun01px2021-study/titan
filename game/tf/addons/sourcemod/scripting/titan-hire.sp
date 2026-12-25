// titan-hire: players hire each other as targets on the Idle server, paid by
// the minute in gems (`!farmmarket`, titantf/titan#1758). The website holds
// the gems and owns every rule (packages/contracts/src/hire-rules.ts,
// apps/server/src/services/hire): this plugin shows the offers of the players
// who are here, relays their choices as `hire.*` events and counts the time.
// The clock runs only while both are here, on opposite teams, with the target
// in place. Kills on the Idle server pay nothing, with or without a job (#1728).
//
// Modules (titan-hire/*.sp): globals, board (offers and jobs from the site and
// what the players are told), clock (once a second), panel (the side panel
// line), actions (events and their refusals), menu (`!farmmarket`), menu-job (its job screens).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <ripext>
#include <titan/api>
#include <titan/version>
#include <titan/common/chat>
#include <titan/common/time>
#include <titan/common/wrap>
#include <titan/events/hire>
#include <titan/hire>
#include <titan/menu>
#include <titan/nopay>
#undef REQUIRE_PLUGIN
#include <titan/afk>
#include <titan/hud>
#include <titan/idle_farm>
#define REQUIRE_PLUGIN

#include "titan-hire/globals.sp"
#include "titan-hire/board.sp"
#include "titan-hire/clock.sp"
#include "titan-hire/panel.sp"
#include "titan-hire/actions.sp"
#include "titan-hire/menu.sp"
#include "titan-hire/menu-job.sp"

public Plugin myinfo =
{
	name = "Titan Hire",
	author = "Titan",
	description = "Farm market of the Idle server: players hire each other as targets, paid by the minute in gems",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public APLRes AskPluginLoad2(Handle myself, bool late, char[] error, int errMax)
{
	CreateNative("TitanHire_IsHiredTarget", Native_IsHiredTarget);
	RegPluginLibrary(TITAN_HIRE_LIBRARY);
	return APLRes_Success;
}

public any Native_IsHiredTarget(Handle plugin, int numParams)
{
	return Clock_IsTarget(GetNativeCell(1));
}

public void OnPluginStart()
{
	RegConsoleCmd("sm_farmmarket", Command_Market, "Hire a player as a target, or stand as one, for gems by the minute (Idle server)");
	HookEvent("player_spawn", Clock_OnSpawn);
	g_bApi = LibraryExists(TITAN_API_LIBRARY);
	g_bHud = LibraryExists("titan-hud");
	CreateTimer(1.0, Clock_Tick, _, TIMER_REPEAT);
	CreateTimer(HIRE_POLL_SECONDS, Timer_Poll, _, TIMER_REPEAT);
	LogMessage("titan-hire: menu sweep, last offer again, market back after an answer, fixed time asks no minutes");
}

public void OnConfigsExecuted()
{
	if (TitanNoPay_Is())
	{
		LogMessage("[hire] Farm market: on, !farmmarket, %d open jobs or questions", g_JobCount);
	}
}

public void OnLibraryAdded(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
	{
		g_bApi = true;
	}
	else if (StrEqual(name, "titan-hud"))
	{
		g_bHud = true;
	}
}

public void OnLibraryRemoved(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
	{
		g_bApi = false;
	}
	else if (StrEqual(name, "titan-hud"))
	{
		g_bHud = false;
	}
}

public void OnMapEnd()
{
	if (g_bApi)
	{
		Clock_MapEnd();
	}
}

public void OnClientDisconnect(int client)
{
	Hire_ResetClient(client);
	Menu_ResetClient(client);
	Menu_ForgetOffer(client);
}

/** The board is read while someone is here to see it, or a job waits for its players. */
public Action Timer_Poll(Handle timer)
{
	bool needed = g_JobCount > 0;
	for (int i = 1; i <= MaxClients && !needed; i++)
	{
		needed = Hire_IsHuman(i);
	}
	if (needed)
	{
		Board_Poll();
	}
	return Plugin_Continue;
}

public Action Command_Market(int client, int args)
{
	if (Hire_IsHuman(client))
	{
		Menu_Open(client);
	}
	return Plugin_Handled;
}

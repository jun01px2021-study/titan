// titan-infection: two zombie modes that only staff start (`sm_infection`), docs/game/INFECTION.md.
// Infection (titantf/titan#378): the infected hunt the humans while the scientists among them collect samples for a
// vaccine. Zombie Escape (titantf/titan#336): the infected are robots, and the humans hold out until a way out opens.
//
// Off by default. While off it hooks nothing, runs no timer and changes no player or setting: only the command exists.
// It pays nothing itself: `sm_servertype` holds the mode's name while it runs, so the zombie kill XP of titan-economy
// and the zombie objectives of titan-law and titan-quests-law count here as in Zombie Mod.
//
// Modules (titan-infection/*.sp): rules-pure (the rules, tested), globals, server (may it run here, settings and
// objectives), look (zombie or robot), sounds (robot voice and steps), players (roles, teams, weapons), samples
// (scientists and the vaccine), evac (the way out), round (the phases of a round), hud, control (start, stop, command).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#include <titan/common/entity>
#include <titan/common/hudplace>
#include <titan/common/tag>
#include <titan/common/tf2>
#include <titan/eventmode>
#include <titan/nopay>
#include <titan/spots>
#include <titan/version>
#undef REQUIRE_PLUGIN
#include <titan/modes>
#include <tf2attributes>
#define REQUIRE_PLUGIN

#include "titan-infection/rules-pure.sp"
#include "titan-infection/globals.sp"
#include "titan-infection/server.sp"
#include "titan-infection/look.sp"
#include "titan-infection/sounds.sp"
#include "titan-infection/players.sp"
#include "titan-infection/samples.sp"
#include "titan-infection/evac.sp"
#include "titan-infection/round.sp"
#include "titan-infection/hud.sp"
#include "titan-infection/control.sp"

public Plugin myinfo =
{
	name = "Titan Infection",
	author = "Titan",
	description = "Infection and Zombie Escape: zombie modes that staff start",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Globals_Init();
	RegAdminCmd("sm_infection", Command_Infection, ADMFLAG_CONFIG, "Zombie modes: sm_infection [infection | escape | stop | status]");
}

public void OnMapEnd()
{
	Control_Stop(false);
	g_bSpotsRead = false;
}

public void OnPluginEnd()
{
	Control_Stop(true);
	TitanSpots_Cleanup();
}

public void OnClientPutInServer(int client)
{
	Globals_ResetClient(client);
}

public void OnClientDisconnect(int client)
{
	Globals_ResetClient(client);
}

/** Another mode asks before it starts, see <titan/eventmode>. */
public Action TitanEventMode_OnAsk(char[] command, int maxlen)
{
	if (g_Kind == InfectionKind_None)
	{
		return Plugin_Continue;
	}
	strcopy(command, maxlen, "sm_infection");
	return Plugin_Stop;
}

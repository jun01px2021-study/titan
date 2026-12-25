// titan-tanks: tank battles, a mode that only staff start (`sm_tanks`), docs/game/TANKS.md (titantf/titan#159).
// Every player is a small tank: 600 health, slow, no jumps, and one cannon that has to reload. The map's own goal
// stays as it is, and the first team that wrecks enough enemy tanks wins the round too.
//
// Off by default. While off it hooks nothing, runs no timer and changes no player: only the command exists.
// It pays nothing itself: a wreck is a normal TF2 kill, so what pays and counts kills does it once, as always.
//
// Modules (titan-tanks/*.sp): rules-pure (the rules, tested), globals, server (may it run here), look (the entities of
// a tank and what they hide), cannon (the shells), tank (a player becomes a tank and gets out again), hud, round (the
// events, the tick and the win), control (start, stop, command).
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
#include <titan/version>
#undef REQUIRE_PLUGIN
#include <titan/modes>
#define REQUIRE_PLUGIN

#include "titan-tanks/rules-pure.sp"
#include "titan-tanks/globals.sp"
#include "titan-tanks/server.sp"
#include "titan-tanks/look.sp"
#include "titan-tanks/cannon.sp"
#include "titan-tanks/tank.sp"
#include "titan-tanks/hud.sp"
#include "titan-tanks/round.sp"
#include "titan-tanks/control.sp"

public Plugin myinfo =
{
	name = "Titan Tanks",
	author = "Titan",
	description = "Tank battles: a mode that staff start",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Globals_Init();
	RegAdminCmd("sm_tanks", Command_Tanks, ADMFLAG_CONFIG, "Tank battles: sm_tanks [start | stop | status]");
}

public void OnMapEnd()
{
	Control_Stop(false);
}

public void OnPluginEnd()
{
	Control_Stop(true);
}

public void OnClientDisconnect(int client)
{
	Tank_Remove(client, false);
	Cannon_Clear(client);
}

/** Another mode asks before it starts, see <titan/eventmode>. */
public Action TitanEventMode_OnAsk(char[] command, int maxlen)
{
	if (!g_bOn)
	{
		return Plugin_Continue;
	}
	strcopy(command, maxlen, "sm_tanks");
	return Plugin_Stop;
}

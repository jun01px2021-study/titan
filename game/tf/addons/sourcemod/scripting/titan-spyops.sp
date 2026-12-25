// titan-spyops: Operation Hollow Crate, a spy mission that only staff start (`sm_spyops`, titantf/titan#379).
// docs/game/SPYOPS.md. RED and BLU race: each team is briefed by its handler, hears from a night clerk where the bomb
// is, may ask a clockmaker how it is wired, and defuses it before the clock ends. Nobody is hurt when it goes off.
//
// Off by default. While off it hooks nothing, runs no timer and changes no player or setting: only the command exists.
// The rewards are those of a won `defuse` team contract (titan-missions): the same two events to the server, which
// decides what is paid. While it runs no team contract can start, so nobody is paid for two at a time.
//
// Modules (titan-spyops/*.sp): rules-pure (the rules, tested; the defuse rules come from titan-missions), globals,
// server (may it run here, the team contracts), contacts (the three NPCs and what they say), bomb (the zone and both
// bars), reward (the events and their answer), hud, control (start, stop, clock, command).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <tf2>
#include <tf2_stocks>
#include <ripext>
#include <titan/api>
#include <titan/common/chat>
#include <titan/common/complete>
#include <titan/common/entity>
#include <titan/common/hudplace>
#include <titan/common/particle>
#include <titan/common/tag>
#include <titan/common/tf2>
#include <titan/eventmode>
#include <titan/events/quests-law>
#include <titan/nopay>
#include <titan/spots>
#include <titan/version>
#undef REQUIRE_PLUGIN
#include <titan/afk>
#include <titan/law>
#include <titan/modes>
#define REQUIRE_PLUGIN

#include "titan-missions/sidequest-defuse-rules.sp"
#include "titan-spyops/rules-pure.sp"
#include "titan-spyops/globals.sp"
#include "titan-spyops/server.sp"
#include "titan-spyops/contacts.sp"
#include "titan-spyops/bomb.sp"
#include "titan-spyops/reward.sp"
#include "titan-spyops/hud.sp"
#include "titan-spyops/control.sp"

public Plugin myinfo =
{
	name = "Titan Spy Operations",
	author = "Titan",
	description = "A spy mission that staff start: contacts to find and a bomb to stop",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Globals_Init();
	RegAdminCmd("sm_spyops", Command_SpyOps, ADMFLAG_CONFIG, "Spy operation: sm_spyops [start | test | stop | status]");
}

public void OnMapEnd()
{
	Control_Stop(false);
	g_bSpotsRead = false;
	g_bMapPaid = false;
}

public void OnPluginEnd()
{
	Reward_Drop(); // the server lets the run lapse, as for a contract of titan-missions
	Control_Stop(true);
	TitanSpots_Cleanup(); // also after an operation that was over before the walk was
}

public void OnClientPutInServer(int client)
{
	g_iHelp[client] = 0;
}

public void OnClientDisconnect(int client)
{
	g_iHelp[client] = 0;
	Titan_GoalReset(client);
}

/** Another mode asks before it starts, see <titan/eventmode>. */
public Action TitanEventMode_OnAsk(char[] command, int maxlen)
{
	if (g_Phase == SpyPhase_Off)
	{
		return Plugin_Continue;
	}
	strcopy(command, maxlen, "sm_spyops");
	return Plugin_Stop;
}

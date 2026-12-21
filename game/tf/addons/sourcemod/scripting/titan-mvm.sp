// titan-mvm — Mann vs. Machine glue and Novus stats (docs/game/ARCHITECTURE.md
// §10.1 "titan-mvm", §13 presentation-gamemodes, §16.2 I11). Replaces the
// legacy mvm_helper.sp (random mission per map), titan/gamemode/mvm.sp
// (wave announcement, final-wave map vote, holiday bomb models) and the MvM
// parts of titan/event.sp (holiday cash models, power-up runes in spawn rooms,
// "Tank Inbound" HUD, vaccinator wearable fix). New: Novus stats ingestion —
// per-player wave stats are sent as `mvm.wave` when a wave ends (won or lost)
// and `mvm.mission.complete` when the mission is won (server-scoped events;
// the server writes NovusSession / NovusWave / NovusMissionCompletion).
//
// MvM currency stays in game (TF2's own cash); credit/item rewards of waves
// are economy's (`xp:waveCompleted` …) and never sent from here. Escort, Raid,
// Demolition (run.sp, #1095) and Civilian (#1096) runs pay capped base XP
// through economy's TitanEconomy_AwardXP.
//
// Robots scale to the number of human defenders (scale.sp, #615): health and
// damage, and below 6 defenders smaller waves and fewer robots alive at once
// (#1073).
//
// Players change the mission between waves with !mission (#683), or pick an
// Escort, Raid or Demolition run there (#1095, titan_mvm_escort / _raid /
// _demolition), the Civilian run: keep 3 friendly Engineers alive (#1096,
// titan_mvm_civilian), or Defend the Fort: keep the fort by the bomb hatch
// standing (#1142, titan_mvm_fort).
//
// Modules (titan-mvm/*.sp): globals, mission, catalog, menu, vote, wave,
// entities, novus, upgrade-files, mission-files, mission-files-assets,
// scale-pure, scale, scale-wave, run-pure, run-fort-pure, run, run-menu,
// run-route, run-civilian, run-raid, run-engineers, run-fort-spot, run-fort,
// run-fort-bar, ma-intel. mission-files puts the custom files of the map's
// missions in the download list and precaches them (#890).
// ma-intel lets RED humans take the buff intel of the Machine Attacks maps,
// which MvM itself never lets defenders pick up (#987).
// chaos, chaos-pure and chaos-effects: Chaos mode on Machine Attacks maps and
// Nightmare missions, voted on with !chaos, with an effect vote every minute (#693).
// chaos-mission: where Chaos may run, judged on the mission running now (#1291).
// ma-vanilla: the Machine Attacks features that need no Machine Attacks map (Chaos) on
// every mvm_ map (titan_mvm_ma_vanilla, #307), with a log line per map of what runs.
// ready: AFK defenders are readied up between waves (#1154). fast: Fast mode,
// 30,000 starting cash and waves that ready up on their own (titan_mvm_fast or
// a !fastmode vote, #1150).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#undef REQUIRE_PLUGIN
#include <titan/chat>
#include <titan/economy>
#include <idlesystem>
#define REQUIRE_PLUGIN
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#include <ripext>
#include <titan/api>
#include <titan/version>
#include <titan/common/number>
#include <titan/common/chat>
#include <titan/common/particle>
#include <titan/events/presentation-gamemodes>
#include <titan/spots>
#include <entitylump>
#include <titan/giant>

#include "titan-mvm/globals.sp"
#include "titan-mvm/mission.sp"
#include "titan-mvm/catalog.sp"
#include "titan-mvm/vote.sp"
#include "titan-mvm/menu.sp"
#include "titan-mvm/wave.sp"
#include "titan-mvm/entities.sp"
#include "titan-mvm/novus.sp"
#include "titan-mvm/upgrade-files.sp"
#include "titan-mvm/mission-files.sp"
#include "titan-mvm/mission-files-assets.sp"
#include "titan-mvm/scale-pure.sp"
#include "titan-mvm/scale.sp"
#include "titan-mvm/scale-wave.sp"
#include "titan-mvm/run-pure.sp"
#include "titan-mvm/run-fort-pure.sp"
#include "titan-mvm/run.sp"
#include "titan-mvm/run-menu.sp"
#include "titan-mvm/run-route.sp"
#include "titan-mvm/run-civilian.sp"
#include "titan-mvm/run-raid.sp"
#include "titan-mvm/run-engineers.sp"
#include "titan-mvm/run-fort-spot.sp"
#include "titan-mvm/run-fort.sp"
#include "titan-mvm/run-fort-bar.sp"
#include "titan-mvm/ma-intel.sp"
#include "titan-mvm/ma-vanilla.sp"
#include "titan-mvm/chaos-pure.sp"
#include "titan-mvm/chaos.sp"
#include "titan-mvm/chaos-effects.sp"
#include "titan-mvm/chaos-mission.sp"
#include "titan-mvm/fast.sp"
#include "titan-mvm/ready.sp"
#if defined TITAN_LIVETEST
#include <titan/test>
#include "titan-mvm/livetest.sp"
#endif

public Plugin myinfo =
{
	name = "Titan MvM",
	author = "Titan",
	description = "MvM missions, wave announcements, holiday models and Novus stats",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public APLRes AskPluginLoad2(Handle myself, bool late, char[] error, int errMax)
{
	Vote_MarkOptional();
	return APLRes_Success;
}

public void OnPluginStart()
{
	g_bApi = LibraryExists(TITAN_API_LIBRARY);
	Mission_Init();
	Vote_Init();
	Menu_Init();
#if defined TITAN_LIVETEST
	LiveTest_Init();
#endif
	Wave_Init();
	Novus_Init();
	Scale_Init();
	Run_Init();
	MaIntel_Init();
	MaVanilla_Init();
	Chaos_Init();
	Fast_Init();
	Ready_Init();
	for (int client = 1; client <= MaxClients; client++)
	{
		Mvm_ResetClient(client);
		if (g_bApi && Mvm_IsHuman(client) && TitanAPI_IsPlayerLoaded(client))
		{
			Mvm_LoadSettings(client);
		}
	}
	if (g_bApi)
	{
		Holiday_Load();
	}
}

public void OnLibraryAdded(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
	{
		g_bApi = true;
		Holiday_Load();
	}
	Ready_OnLibrary(name, true);
}

public void OnLibraryRemoved(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
	{
		g_bApi = false;
	}
	Ready_OnLibrary(name, false);
}

public void OnMapStart()
{
	Novus_OnMapStart();
	UpgradeFiles_OnMapStart();
	Mission_LoadRandom();
	MissionFiles_OnMapStart();
	Scale_Reset();
	Scale_Update();
	Run_OnMapStart();
	MaIntel_OnMapStart();
	Chaos_OnMapStart();
	Ready_OnMapStart();
}

public void OnConfigsExecuted()
{
	Run_OnConfigsExecuted();
	MaVanilla_OnConfigsExecuted();
}

public void OnMapEnd()
{
	Mission_OnMapEnd();
	Run_OnMapEnd();
	Chaos_OnMapEnd();
	Fast_OnMapEnd();
	// TF2 sets up the next map's robots with tf_mvm_max_invaders: the server's own value.
	Scale_Reset();
}

public void OnPluginEnd()
{
	Scale_Reset();
	Run_OnPluginEnd();
}

public void OnClientDisconnect_Post(int client)
{
	Scale_Update();
}

public void OnClientDisconnect(int client)
{
	Novus_OnDisconnect(client);
	Scale_OnDisconnect(client);
	Run_OnDisconnect(client);
	MaIntel_OnDisconnect(client);
	Chaos_OnDisconnect(client);
	Fast_OnDisconnect(client);
	Ready_OnDisconnect(client);
	Mvm_ResetClient(client);
}

public void TitanAPI_OnBootstrap()
{
	Holiday_Load();
}

public void TitanAPI_OnPlayerLoaded(int client, bool fromCache)
{
	Mvm_LoadSettings(client);
}

public void TitanAPI_OnPlayerSectionUpdated(int client, const char[] section)
{
	if (StrEqual(section, "settings"))
	{
		Mvm_LoadSettings(client);
	}
}

public void OnEntityCreated(int entity, const char[] classname)
{
	Entities_OnCreated(entity, classname);
	MaIntel_OnCreated(entity, classname);
}

public Action OnPlayerRunCmd(int client, int &buttons, int &impulse, float vel[3], float angles[3], int &weapon)
{
	return Civilian_RunCmd(client, buttons, vel, angles);
}

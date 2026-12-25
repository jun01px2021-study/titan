// Test plugin of game/tests/legends-mvm.sh (titantf/titan#1974, #1975, #1982): two bots on RED who stand in for
// players, next to the real titan-legends, titan-law and titan-mvm. Never on a live server.
//
//   leg_bots                  Person One and Person Two join RED
//   leg_wave                  the next wave starts
//   leg_win <0 | 1>           robots die as they come, so the wave is won
//   leg_egg <1-7>             Person One goes to an open place and hatches this Legend Egg, with the natives the item uses
//   leg_shoot <1-7> <1 | 2>   Person One, or both, hurt this Legend each second until it is dead
//
// No command touches a Legend but leg_shoot. While a wave runs one robot dies every 3 s, so that new ones keep coming.
// Lines: "LEG loaded", "LEG bots in", "LEG wave runs", "LEG robot came <s> s into the wave" (from 21 s on),
// "LEG egg <slot> hatched as <name>", "LEG no egg <slot>: <why>", "LEG Legend <slot> is dead",
// "LEG law <name> <code> +<n>" (what titan-law told every plugin, titan-contracts among them).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#include <titan/spots>
#undef REQUIRE_PLUGIN
#include <titan/legends>

#define EGG_TRIES 40
#define SHOT 500.0

static const char NUMERALS[][] = {"", "I", "II", "III", "IV", "V", "VI", "VII"};

int g_iBots[2];
bool g_bWin;
bool g_bRuns;
float g_fWaveAt;
int g_iTicks;
int g_iEgg;
int g_iEggTries;
int g_iShoot;
int g_iShooters;

public Plugin myinfo =
{
	name = "Titan test: beaten Legends on MvM",
	author = "Titan",
	description = "Hatches Legend Eggs in waves with two bots",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	RegServerCmd("leg_bots", Command_Bots);
	RegServerCmd("leg_wave", Command_Wave);
	RegServerCmd("leg_win", Command_Win);
	RegServerCmd("leg_egg", Command_Egg);
	RegServerCmd("leg_shoot", Command_Shoot);
	HookEvent("player_spawn", OnSpawn);
}

public void OnPluginEnd()
{
	TitanSpots_Cleanup();
}

public void OnMapStart()
{
	TitanSpots_OnMapStart();
	g_iBots[0] = 0;
	g_iBots[1] = 0;
	g_bRuns = false;
	g_iEgg = 0;
	g_iShoot = 0;
	CreateTimer(1.0, Tick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	LogMessage("LEG loaded");
}

Action Command_Bots(int args)
{
	// titan-law takes a bot with such a name for a person when it is built with TITAN_BOTTEST.
	g_iBots[0] = CreateFakeClient("Person One");
	g_iBots[1] = CreateFakeClient("Person Two");
	CreateTimer(3.0, Timer_Join, _, TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Handled;
}

Action Timer_Join(Handle timer)
{
	for (int i = 0; i < sizeof(g_iBots); i++)
	{
		if (g_iBots[i] < 1)
		{
			LogMessage("LEG bot %d did not come", i + 1);
			return Plugin_Stop;
		}
		ChangeClientTeam(g_iBots[i], 2);
		TF2_SetPlayerClass(g_iBots[i], TFClass_Soldier);
		TF2_RespawnPlayer(g_iBots[i]);
	}
	LogMessage("LEG bots in");
	return Plugin_Stop;
}

Action Command_Wave(int args)
{
	if (!Here(g_iBots[0]) || !Here(g_iBots[1]))
	{
		LogMessage("LEG a bot is not in the game");
		return Plugin_Handled;
	}
	FakeClientCommand(g_iBots[0], "tournament_player_readystate 1");
	FakeClientCommand(g_iBots[1], "tournament_player_readystate 1");
	FindConVar("tf_mvm_min_players_to_start").IntValue = 0;
	GameRules_SetProp("m_bAwaitingReadyRestart", 0);
	GameRules_SetPropFloat("m_flRestartRoundTime", GetGameTime() + 1.0);
	return Plugin_Handled;
}

Action Command_Win(int args)
{
	g_bWin = GetCmdArgInt(1) != 0;
	return Plugin_Handled;
}

Action Command_Egg(int args)
{
	int slot = GetCmdArgInt(1);
	if (slot < 1 || slot > 7 || g_iEgg != 0 || !Here(g_iBots[0]))
	{
		LogMessage("LEG no egg %d: not now", slot);
		return Plugin_Handled;
	}
	g_iEgg = slot;
	g_iEggTries = 0;
	CreateTimer(0.5, Timer_Egg, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Handled;
}

Action Timer_Egg(Handle timer)
{
	char why[256];
	if (Egg_Try(why, sizeof(why)))
	{
		g_iEgg = 0;
		return Plugin_Stop;
	}
	if (++g_iEggTries < EGG_TRIES)
	{
		return Plugin_Continue;
	}
	LogMessage("LEG no egg %d: %s", g_iEgg, why);
	g_iEgg = 0;
	return Plugin_Stop;
}

/** One random open place, eight directions: the plugin itself says where a Legend may hatch, as it does for a player. */
bool Egg_Try(char[] why, int maxlen)
{
	int bot = g_iBots[0];
	if (!Here(bot))
	{
		strcopy(why, maxlen, "the bot is dead");
		return false;
	}
	static const float radius[] = {160.0, 120.0, 96.0};
	TitanSpotOptions opt;
	opt.Init();
	opt.side = TitanSpotSide_Any;
	opt.hullRadius = radius[g_iEggTries % sizeof(radius)];
	opt.hullHeight = 150.0;
	opt.remember = false;
	float spots[1][3];
	TitanSpotSource sources[1];
	int found = TitanSpots_Find(spots, sources, opt);
	if (found == 0)
	{
		TitanSpots_Summary("legends-mvm", found, 1, sources, why, maxlen);
		return false;
	}
	float feet[3], angles[3];
	feet = spots[0];
	feet[2] += 2.0;
	angles[0] = 30.0; // the ground about 120 units ahead
	TitanLegendsEgg result;
	int seconds;
	for (int turn = 0; turn < 8; turn++)
	{
		angles[1] = 45.0 * float(turn) - 180.0;
		TeleportEntity(bot, feet, angles, view_as<float>({0.0, 0.0, 0.0}));
		result = TitanLegends_CanSpawnFromEgg(bot, g_iEgg, seconds);
		if (result == TitanLegendsEgg_Ok)
		{
			char name[128];
			result = TitanLegends_SpawnFromEgg(bot, g_iEgg, name, sizeof(name), seconds);
			if (result == TitanLegendsEgg_Ok)
			{
				LogMessage("LEG egg %d hatched as %s", g_iEgg, name);
				return true;
			}
		}
		if (result != TitanLegendsEgg_BadPlace)
		{
			break; // another direction does not help
		}
	}
	FormatEx(why, maxlen, "refused, result %d", view_as<int>(result));
	return false;
}

Action Command_Shoot(int args)
{
	g_iShoot = GetCmdArgInt(1);
	g_iShooters = GetCmdArgInt(2);
	if (g_iShoot < 1 || g_iShoot > 7 || g_iShooters < 1 || g_iShooters > 2)
	{
		LogMessage("LEG leg_shoot <1-7> <1 | 2>");
		g_iShoot = 0;
	}
	return Plugin_Handled;
}

/** titan-law tells every plugin of a player's progress (include/titan/law.inc). */
public void Titan_OnLaw(int client, const char[] code, int amount, int client2, int extra)
{
	if (strncmp(code, "destroy_legend_", 15) == 0)
	{
		LogMessage("LEG law %N %s +%d", client, code, amount);
	}
}

void OnSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	float into = GetGameTime() - g_fWaveAt;
	if (g_bRuns && into >= 21.0 && client > 0 && IsClientInGame(client) && GetClientTeam(client) == 3)
	{
		LogMessage("LEG robot came %d s into the wave", RoundToFloor(into));
	}
}

bool Here(int bot)
{
	return bot > 0 && IsClientInGame(bot) && IsPlayerAlive(bot);
}

Action Tick(Handle timer)
{
	Keep(g_iBots[0]);
	Keep(g_iBots[1]);
	bool runs = Fighting();
	if (runs && !g_bRuns)
	{
		g_fWaveAt = GetGameTime();
		LogMessage("LEG wave runs");
	}
	g_bRuns = runs;
	if (!runs)
	{
		return Plugin_Continue;
	}
	g_iTicks++;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Here(client) || GetClientTeam(client) != 3 || LegendSlot(client) != 0)
		{
			continue;
		}
		if (g_bWin)
		{
			ForcePlayerSuicide(client);
		}
		// Its new name can come a moment after it became a Legend, the giant flag is there at once.
		else if (g_iTicks % 3 == 0 && !GetEntProp(client, Prop_Send, "m_bIsMiniBoss"))
		{
			ForcePlayerSuicide(client);
			break;
		}
	}
	Shoot();
	return Plugin_Continue;
}

/** TF2 counts no bot before a wave, so for TF2 these two are players. The robots cannot end the test. */
void Keep(int bot)
{
	if (bot < 1 || !IsClientInGame(bot))
	{
		return;
	}
	SetEntityFlags(bot, GetEntityFlags(bot) & ~FL_FAKECLIENT);
	SetEntProp(bot, Prop_Data, "m_takedamage", 0);
}

bool Fighting()
{
	int resource = FindEntityByClassname(-1, "tf_objective_resource");
	return GameRules_GetRoundState() == RoundState_RoundRunning && resource != -1
		&& !GetEntProp(resource, Prop_Send, "m_bMannVsMachineBetweenWaves");
}

/** The slot of the Legend this robot is, by its name "Legend IV <dot> Name"; 0 when it is none. */
int LegendSlot(int client)
{
	char name[MAX_NAME_LENGTH], parts[3][16];
	GetClientName(client, name, sizeof(name));
	if (ExplodeString(name, " ", parts, sizeof(parts), sizeof(parts[])) < 2 || !StrEqual(parts[0], "Legend"))
	{
		return 0;
	}
	for (int slot = 1; slot < sizeof(NUMERALS); slot++)
	{
		if (StrEqual(parts[1], NUMERALS[slot]))
		{
			return slot;
		}
	}
	return 0;
}

/** Ordinary damage, through every damage hook. A Legend fresh out of a robot can be invulnerable: next second again. */
void Shoot()
{
	if (g_iShoot == 0)
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Here(client) || GetClientTeam(client) != 3 || LegendSlot(client) != g_iShoot)
		{
			continue;
		}
		for (int i = 0; i < g_iShooters && IsPlayerAlive(client); i++)
		{
			SDKHooks_TakeDamage(client, g_iBots[i], g_iBots[i], SHOT, DMG_BULLET, -1, NULL_VECTOR, NULL_VECTOR, false);
		}
		if (!IsPlayerAlive(client))
		{
			LogMessage("LEG Legend %d is dead", g_iShoot);
			g_iShoot = 0;
		}
		return;
	}
}

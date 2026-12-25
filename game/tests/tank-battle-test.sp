// Watches the real titan-tanks on bots, for game/tests/tank-battle.sh (titantf/titan#159). Never on a live server. It
// starts and stops nothing itself: it reads what the game has, holds the bots still or lets them go, and logs numbers.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>

#define RED 2
#define BLU 3
#define SLOTS 6
#define SAMPLE 0.25          // seconds between two looks at the battle
#define SETTLE 1.0           // seconds a new tank has to slow down before its speed counts
#define TOO_FAST 230.0       // a Heavy walks this; a tank should do 200
#define SHELL_DAMAGE 120.0   // a Soldier's own rocket has 90
#define HIDDEN_BODY 6        // m_nRenderFX that hides a player model
#define HAT_ITEM 30601

/** The entities of a tank, each one fixed to the one before it; both tracks to the body. */
enum
{
	Part_Anchor = 0,
	Part_Body,
	Part_Left,
	Part_Right,
	Part_Count
}
static const char s_sModels[Part_Count][] =
{
	"models/items/ammopack_small.mdl",
	"models/bots/boss_bot/boss_tank.mdl",
	"models/bots/boss_bot/tank_track_L.mdl",
	"models/bots/boss_bot/tank_track_R.mdl"
};
static const char s_sClasses[][] = { "none", "scout", "sniper", "soldier", "demoman", "medic", "heavy", "pyro", "spy", "engineer" };

Handle g_hEquip;
int g_iDamageOffset;
bool g_bStill = true;            // bots do nothing
bool g_bBattle;                  // the battle is measured, until it is won
float g_flBegan;
int g_iWrecks[4], g_iByShell;
int g_iShells, g_iHits, g_iHurt, g_iHardest;
float g_flShellDamage[2], g_flShellSpeed[2], g_flLoading; // least and most
int g_iSamples, g_iTooFast, g_iMoving, g_iRolling;
float g_flTopSpeed;
float g_flDriven[MAXPLAYERS + 1];
float g_flSpeed[MAXPLAYERS + 1]; // the speed that his last move had: TF2 works it out again for bots after each move
float g_flTankSince[MAXPLAYERS + 1];
float g_flShot[MAXPLAYERS + 1];
float g_flDied[MAXPLAYERS + 1];
float g_flJumpUntil[MAXPLAYERS + 1];
float g_flFrom[MAXPLAYERS + 1], g_flTop[MAXPLAYERS + 1]; // heights of a jump or a drop
int g_iFallHurt[MAXPLAYERS + 1];

#include "tank-battle/bots.inc"
#include "tank-battle/battle.inc"

public Plugin myinfo = { name = "tank battle test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

public void OnPluginStart()
{
	GameData conf = new GameData("tf2.titan");
	StartPrepSDKCall(SDKCall_Player);
	PrepSDKCall_SetFromConf(conf, SDKConf_Virtual, "CTFPlayer::EquipWearable");
	PrepSDKCall_AddParameter(SDKType_CBaseEntity, SDKPass_Pointer);
	g_hEquip = EndPrepSDKCall();
	delete conf;
	g_iDamageOffset = FindSendPropInfo("CTFProjectile_Rocket", "m_iDeflected") + 4;
	HookEvent("player_spawn", Event_Spawn);
	HookEvent("player_death", Event_Death);
	HookEvent("player_hurt", Event_Hurt);
	HookEvent("teamplay_round_start", Event_Start);
	HookEvent("teamplay_round_win", Event_Win);
	RegServerCmd("tt_still", Command_Still);
	RegServerCmd("tt_hats", Command_Hats);
	RegServerCmd("tt_building", Command_Building);
	RegServerCmd("tt_state", Command_State);
	RegServerCmd("tt_count", Command_Count);
	RegServerCmd("tt_back", Command_Back);
	RegServerCmd("tt_jump", Command_Jump);
	RegServerCmd("tt_drop", Command_Drop);
	RegServerCmd("tt_taunt", Command_Taunt);
	RegServerCmd("tt_health", Command_Health);
	RegServerCmd("tt_supply", Command_Supply);
	RegServerCmd("tt_respawn", Command_Respawn);
	RegServerCmd("tt_kick", Command_Kick);
	RegServerCmd("tt_battle", Command_Battle);
	CreateTimer(SAMPLE, Timer_Sample, _, TIMER_REPEAT);
}

public void OnClientPutInServer(int client)
{
	SDKHook(client, SDKHook_PreThinkPost, Client_OnMove);
}

public void Client_OnMove(int client)
{
	if (g_bStill && IsPlayerAlive(client))
	{
		TF2_RemovePlayerDisguise(client); // a disguised Spy has the speed of the class that he looks like
	}
	g_flSpeed[client] = GetEntPropFloat(client, Prop_Send, "m_flMaxspeed");
}

public void OnConfigsExecuted()
{
	LogMessage("Tanks test: ready.");
}

public void OnClientDisconnect(int client)
{
	g_flJumpUntil[client] = 0.0;
	g_flTankSince[client] = 0.0;
	g_flShot[client] = 0.0;
	g_flDied[client] = 0.0;
	g_flDriven[client] = 0.0;
}

bool Plays(int client)
{
	return client >= 1 && client <= MaxClients && IsClientInGame(client) && !IsClientSourceTV(client)
		&& GetClientTeam(client) >= RED && IsPlayerAlive(client);
}

/** The bot of the class in the command's first argument on `team`, alive. */
int Bot(int team = RED)
{
	char name[16];
	GetCmdArg(1, name, sizeof(name));
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Plays(client) && GetClientTeam(client) == team && StrEqual(s_sClasses[ClassOf(client)], name))
		{
			return client;
		}
	}
	LogMessage("Tanks test: no living %s", name);
	return 0;
}

int ClassOf(int client)
{
	return view_as<int>(TF2_GetPlayerClass(client));
}

// What the game has

/** The part of a tank that a prop is, -1 for any other prop. */
int PartOf(int prop)
{
	char model[PLATFORM_MAX_PATH];
	GetEntPropString(prop, Prop_Data, "m_ModelName", model, sizeof(model));
	for (int i = 0; i < Part_Count; i++)
	{
		if (StrEqual(model, s_sModels[i], false))
		{
			return i;
		}
	}
	return -1;
}

/** How many parts of the tank are around the player, each fixed to the right one: 4 is a whole tank. */
int Parts(int client, int part[Part_Count])
{
	int prop = -1, count = 0;
	for (int i = 0; i < Part_Count; i++)
	{
		part[i] = -1;
	}
	while ((prop = FindEntityByClassname(prop, "prop_dynamic*")) != -1)
	{
		int which = GetEntPropEnt(prop, Prop_Send, "m_hOwnerEntity") == client ? PartOf(prop) : -1;
		if (which != -1)
		{
			part[which] = prop;
		}
	}
	for (int i = 0; i < Part_Count; i++)
	{
		int parent = i == Part_Anchor ? client : part[i == Part_Body ? Part_Anchor : Part_Body];
		count += part[i] != -1 && parent != -1 && GetEntPropEnt(part[i], Prop_Data, "m_hMoveParent") == parent ? 1 : 0;
	}
	return count;
}

/** Every part of every tank on the map; `strays` are those whose player is gone or dead for a while. */
int AllParts(int &strays)
{
	int prop = -1, count = 0;
	strays = 0;
	while ((prop = FindEntityByClassname(prop, "prop_dynamic*")) != -1)
	{
		int owner = GetEntPropEnt(prop, Prop_Send, "m_hOwnerEntity");
		int which = PartOf(prop);
		if (which == -1 || (which == Part_Anchor && owner == -1)) // the map may have an ammo pack
		{
			continue;
		}
		count++;
		bool alive = owner >= 1 && owner <= MaxClients && IsClientInGame(owner)
			&& (IsPlayerAlive(owner) || GetGameTime() - g_flDied[owner] < 0.5);
		strays += alive ? 0 : 1;
	}
	return count;
}

int Shells()
{
	int rocket = -1, count = 0;
	while ((rocket = FindEntityByClassname(rocket, "tf_projectile_rocket")) != -1)
	{
		count += GetEntDataFloat(rocket, g_iDamageOffset) == SHELL_DAMAGE ? 1 : 0;
	}
	return count;
}

/** Not the blueprint that an Engineer holds before he builds. */
int Buildings()
{
	int building = -1, count = 0;
	while ((building = FindEntityByClassname(building, "obj_*")) != -1)
	{
		count += GetEntPropEnt(building, Prop_Send, "m_hBuilder") != -1 && !GetEntProp(building, Prop_Send, "m_bPlacing") ? 1 : 0;
	}
	return count;
}

/** Weapons and hats of the player that are not drawn. */
int Hidden(int client)
{
	int count = 0, worn = -1;
	for (int slot = 0; slot < SLOTS; slot++)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		count += weapon != -1 && GetEntityRenderMode(weapon) == RENDER_NONE ? 1 : 0;
	}
	while ((worn = FindEntityByClassname(worn, "tf_wearable*")) != -1)
	{
		count += GetEntPropEnt(worn, Prop_Send, "m_hOwnerEntity") == client && GetEntityRenderMode(worn) == RENDER_NONE ? 1 : 0;
	}
	return count;
}

float Height(int client)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	return pos[2];
}

// Reports

/** tt_state <label>: each living RED bot as the game has him. */
public Action Command_State(int args)
{
	char label[32];
	GetCmdArg(1, label, sizeof(label));
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Plays(client) || GetClientTeam(client) != RED)
		{
			continue;
		}
		char weapons[64];
		for (int slot = 0; slot < SLOTS; slot++)
		{
			int weapon = GetPlayerWeaponSlot(client, slot);
			if (weapon == -1)
			{
				StrCat(weapons, sizeof(weapons), " -");
			}
			else
			{
				Format(weapons, sizeof(weapons), "%s %d", weapons, GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex"));
			}
		}
		int part[Part_Count];
		LogMessage("Tanks test: state %s: %s health %d speed %.0f weapons%s fx %d camera %d hidden %d parts %d", label,
			s_sClasses[ClassOf(client)], GetClientHealth(client), g_flSpeed[client],
			weapons, GetEntProp(client, Prop_Send, "m_nRenderFX"), GetEntProp(client, Prop_Send, "m_nForceTauntCam"),
			Hidden(client), Parts(client, part));
	}
	return Plugin_Handled;
}

void Count(const char[] label)
{
	int alive = 0, tanks = 0, strays, part[Part_Count];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Plays(client))
		{
			alive++;
			tanks += Parts(client, part) == Part_Count && GetClientHealth(client) > 0 && GetPlayerWeaponSlot(client, 0) == -1 ? 1 : 0;
		}
	}
	int parts = AllParts(strays);
	LogMessage("Tanks test: count %s: %d alive, %d tanks, %d parts, %d strays, %d buildings, %d shells.", label, alive, tanks,
		parts, strays, Buildings(), Shells());
}

/** tt_count <label> */
public Action Command_Count(int args)
{
	char label[32];
	GetCmdArg(1, label, sizeof(label));
	Count(label);
	return Plugin_Handled;
}

/** Is everybody a normal player of his class again, and is nothing of the mode left on the map? */
void Back(const char[] label)
{
	int alive = 0, wrong = 0, losers = 0, dazed = 0, strays, part[Part_Count];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Plays(client))
		{
			continue;
		}
		alive++;
		int fx = GetEntProp(client, Prop_Send, "m_nRenderFX"), camera = GetEntProp(client, Prop_Send, "m_nForceTauntCam");
		int health = GetClientHealth(client), hidden = Hidden(client), parts = Parts(client, part);
		bool armed = GetPlayerWeaponSlot(client, 0) != -1;
		if (fx == HIDDEN_BODY || camera != 0 || hidden != 0 || parts != 0 || !armed || health > 450) // a healed Heavy
		{
			wrong++;
			LogMessage("Tanks test: not back %s: %s health %d fx %d camera %d hidden %d parts %d first weapon %d", label,
				s_sClasses[ClassOf(client)], health, fx, camera, hidden, parts, armed);
		}
		if (GameRules_GetRoundState() == RoundState_TeamWin && GetClientTeam(client) != GameRules_GetProp("m_iWinningTeam"))
		{
			losers++;
			dazed += TF2_IsPlayerInCondition(client, TFCond_Dazed) ? 1 : 0;
		}
	}
	int all = AllParts(strays);
	LogMessage("Tanks test: back %s: %d alive, %d not back, %d parts, %d shells; %d of %d losers are in TF2's loser state.", label,
		alive, wrong, all, Shells(), dazed, losers);
}

/** tt_back <label> */
public Action Command_Back(int args)
{
	char label[32];
	GetCmdArg(1, label, sizeof(label));
	Back(label);
	return Plugin_Handled;
}

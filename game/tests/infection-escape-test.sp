// Watches the real titan-infection on bots, for game/tests/infection-escape.sh (titantf/titan#336). Never on a live
// server. It starts and stops nothing itself: it reads what the game has, moves or kills bots when it is told to, and
// logs what it sees. Bots named "Person..." stand in for players: titan-law and titan-economy are built that way for it.
//
//   ze_still <0 | 1>    1: bots do nothing; 0: they play
//   ze_state <name>     one line for every bot: team, health, speed, weapons, model
//   ze_server <name>    the settings the mode changes, and what of the map is off
//   ze_pay              a Person on RED kills a robot
//   ze_down             every human dies but one Person
//   ze_last             a Person who is a robot kills the last human
//   ze_guard <0 | 1>    1: no human is hurt, but by ze_down and ze_last
//   ze_goal <none | in | out>  in: one human stands at the way out; out: nobody gets near it
//   ze_sound <name>     a human and a robot take a step and speak
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#undef REQUIRE_PLUGIN
#include <titan/law>
#include <titan/modes>

#define RED 2
#define BLU 3
#define SLOTS 6
#define NEAR 220.0   // RULES_SAFE_RADIUS of titan-infection
#define AWAY 500.0

static const char s_sClasses[][] = { "none", "scout", "sniper", "soldier", "demoman", "medic", "heavy", "pyro", "spy", "engineer" };
static const char s_sCvars[][] = { "mp_autoteambalance", "mp_teams_unbalance_limit", "mp_scrambleteams_auto", "tf_dropped_weapon_lifetime", "sm_servertype" };
static const char s_sLine[] = "battlecry01.mp3"; // every class has it, as a person and as a robot

enum Goal
{
	Goal_None = 0,
	Goal_In,
	Goal_Out
}

bool g_bStill = true;
bool g_bGuard;
Goal g_Goal = Goal_None;
bool g_bOpen;             // the way out was seen this round
float g_flWayOut[3];
int g_iRobotSteps;        // steps of robots while they play
bool g_bAfter;            // the hook behind the mode's own is there
bool g_bTest;             // the sounds of ze_sound play now
int g_iBefore, g_iAfter;  // heard ahead of the mode's hook and behind it
StringMap g_hLaw;

public Plugin myinfo = { name = "infection escape test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

public void OnPluginStart()
{
	// titan-modes, titan-economy and titan-law read the mode from it. On the servers their configs make it.
	CreateConVar("sm_servertype", "Escape Test", "Test server");
	g_hLaw = new StringMap();
	HookEvent("teamplay_round_win", Event_Win);
	HookEvent("teamplay_round_start", Event_Start);
	AddNormalSoundHook(Sound_Before); // ahead of the mode's own: it sees what the game wanted to play
	AddTempEntHook("BeamRingPoint", Ring);
	RegServerCmd("ze_still", Command_Still);
	RegServerCmd("ze_state", Command_State);
	RegServerCmd("ze_server", Command_Server);
	RegServerCmd("ze_pay", Command_Pay);
	RegServerCmd("ze_down", Command_Down);
	RegServerCmd("ze_last", Command_Last);
	RegServerCmd("ze_guard", Command_Guard);
	RegServerCmd("ze_goal", Command_Goal);
	RegServerCmd("ze_sound", Command_Sound);
	CreateTimer(0.5, Timer_Goal, _, TIMER_REPEAT);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			OnClientPutInServer(client);
		}
	}
}

public void OnConfigsExecuted()
{
	LogMessage("Escape test: ready.");
}

public void OnClientPutInServer(int client)
{
	SDKHook(client, SDKHook_OnTakeDamage, Hurt);
}

bool Plays(int client)
{
	return client >= 1 && client <= MaxClients && IsClientInGame(client) && GetClientTeam(client) >= RED && IsPlayerAlive(client);
}

bool IsPerson(int client)
{
	char name[MAX_NAME_LENGTH];
	return GetClientName(client, name, sizeof(name)) && strncmp(name, "Person", 6) == 0;
}

/** The first living bot of a team; 1: a Person, 0: another one, -1: any. */
int Find(int team, int person)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Plays(client) && GetClientTeam(client) == team && (person == -1 || IsPerson(client) == (person == 1)))
		{
			return client;
		}
	}
	return 0;
}

int ClassOf(int client)
{
	return view_as<int>(TF2_GetPlayerClass(client));
}

// The bots

public Action Command_Still(int args)
{
	g_bStill = GetCmdArgInt(1) != 0;
	return Plugin_Handled;
}

public Action OnPlayerRunCmd(int client, int &buttons, int &impulse, float vel[3], float angles[3], int &weapon)
{
	if (!g_bStill || !IsPlayerAlive(client))
	{
		return Plugin_Continue;
	}
	buttons = 0;
	impulse = 0;
	weapon = 0;
	vel[0] = 0.0;
	vel[1] = 0.0;
	vel[2] = 0.0;
	return Plugin_Changed;
}

public Action Command_Guard(int args)
{
	g_bGuard = GetCmdArgInt(1) != 0;
	return Plugin_Handled;
}

public Action Hurt(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	if (!g_bGuard || GetClientTeam(victim) != RED)
	{
		return Plugin_Continue;
	}
	damage = 0.0;
	return Plugin_Handled;
}

/** Where a kit lies near the middle of the map: never in a spawn room, where a kill pays nothing. */
bool Middle(float pos[3])
{
	static const char kits[][] = { "item_healthkit_*", "item_ammopack_*" };
	int point = FindEntityByClassname(-1, "team_control_point");
	float from[3], at[3], best = -1.0;
	if (point == -1)
	{
		return false;
	}
	GetEntPropVector(point, Prop_Data, "m_vecAbsOrigin", from);
	for (int i = 0; i < sizeof(kits); i++)
	{
		int kit = -1;
		while ((kit = FindEntityByClassname(kit, kits[i])) != -1)
		{
			GetEntPropVector(kit, Prop_Data, "m_vecAbsOrigin", at);
			float far = GetVectorDistance(from, at);
			if (best < 0.0 || far < best)
			{
				best = far;
				pos = at;
				pos[2] += 12.0;
			}
		}
	}
	return best >= 0.0;
}

/** `victim` goes out of its spawn room and is killed there by `attacker` half a second later. */
void Kill(const char[] what, int attacker, int victim)
{
	float pos[3];
	if (!attacker || !victim || !Middle(pos))
	{
		LogMessage("Escape test: %s: nobody to do it (%d kills %d)", what, attacker, victim);
		return;
	}
	TeleportEntity(victim, pos, NULL_VECTOR, { 0.0, 0.0, 0.0 });
	DataPack pack;
	CreateDataTimer(0.5, Timer_Kill, pack);
	pack.WriteString(what);
	pack.WriteCell(attacker);
	pack.WriteCell(victim);
}

public Action Timer_Kill(Handle timer, DataPack pack)
{
	char what[16];
	pack.Reset();
	pack.ReadString(what, sizeof(what));
	int attacker = pack.ReadCell(), victim = pack.ReadCell();
	if (Plays(attacker) && Plays(victim))
	{
		SDKHooks_TakeDamage(victim, attacker, attacker, 5000.0, DMG_CLUB);
	}
	LogMessage("Escape test: %s: %s", what, IsClientInGame(victim) && !IsPlayerAlive(victim) ? "dead" : "still alive");
	return Plugin_Stop;
}

public Action Command_Pay(int args)
{
	Kill("pay", Find(RED, 1), Find(BLU, -1));
	return Plugin_Handled;
}

public Action Command_Last(int args)
{
	Kill("last", Find(BLU, 1), Find(RED, -1));
	return Plugin_Handled;
}

public Action Command_Down(int args)
{
	int stays = Find(RED, 1), count = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Plays(client) && GetClientTeam(client) == RED && client != stays)
		{
			ForcePlayerSuicide(client);
			count++;
		}
	}
	LogMessage("Escape test: down: %d humans died", count);
	return Plugin_Handled;
}

// The way out

public Action Command_Goal(int args)
{
	char word[8];
	GetCmdArg(1, word, sizeof(word));
	g_Goal = StrEqual(word, "in") ? Goal_In : StrEqual(word, "out") ? Goal_Out : Goal_None;
	return Plugin_Handled;
}

/** The ring that shows the way out: its middle is 8 units above the place. */
public Action Ring(const char[] name, const int[] players, int count, float delay)
{
	TE_ReadVector("m_vecCenter", g_flWayOut);
	g_flWayOut[2] -= 8.0;
	if (!g_bOpen)
	{
		g_bOpen = true;
		float ground[3], spawn[3];
		Spawn(spawn);
		ground = g_flWayOut;
		ground[2] += 20.0;
		TR_TraceRayFilter(ground, { 90.0, 0.0, 0.0 }, MASK_PLAYERSOLID_BRUSHONLY, RayType_Infinite, Trace_World);
		TR_GetEndPosition(ground);
		LogMessage("Escape test: way out: open, %.0f units above the ground, %.0f from the RED spawn", g_flWayOut[2] - ground[2],
			GetVectorDistance(g_flWayOut, spawn));
	}
	return Plugin_Continue;
}

public bool Trace_World(int entity, int mask)
{
	return entity == 0;
}

/** The RED spawn point that is farthest from the way out. */
void Spawn(float best[3])
{
	float at[3], most = -1.0;
	int spawn = -1;
	while ((spawn = FindEntityByClassname(spawn, "info_player_teamspawn")) != -1)
	{
		GetEntPropVector(spawn, Prop_Data, "m_vecAbsOrigin", at);
		float far = GetVectorDistance(at, g_flWayOut);
		if (GetEntProp(spawn, Prop_Data, "m_iTeamNum") == RED && far > most)
		{
			most = far;
			best = at;
		}
	}
}

int Safe(float radius)
{
	int count = 0;
	float at[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_bOpen && Plays(client) && GetClientTeam(client) == RED)
		{
			GetClientAbsOrigin(client, at);
			count += GetVectorDistance(at, g_flWayOut) <= radius ? 1 : 0;
		}
	}
	return count;
}

public Action Timer_Goal(Handle timer)
{
	for (int client = 1; client <= MaxClients && g_bGuard; client++)
	{
		if (Plays(client) && GetClientTeam(client) == RED)
		{
			SetEntityHealth(client, 900); // what the mode takes in a spawn room asks no hook
		}
	}
	if (!g_bOpen || g_Goal == Goal_None)
	{
		return Plugin_Continue;
	}
	float at[3], to[3];
	if (g_Goal == Goal_In)
	{
		int client = Find(RED, -1);
		if (client)
		{
			to = g_flWayOut;
			to[2] += 4.0;
			TeleportEntity(client, to, NULL_VECTOR, { 0.0, 0.0, 0.0 });
		}
		return Plugin_Continue;
	}
	Spawn(to);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Plays(client) && GetClientTeam(client) == RED)
		{
			GetClientAbsOrigin(client, at);
			if (GetVectorDistance(at, g_flWayOut) < AWAY)
			{
				TeleportEntity(client, to, NULL_VECTOR, { 0.0, 0.0, 0.0 });
			}
		}
	}
	return Plugin_Continue;
}

public void Event_Win(Event event, const char[] name, bool dontBroadcast)
{
	int humans = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		humans += Plays(client) && GetClientTeam(client) == RED ? 1 : 0;
	}
	LogMessage("Escape test: won: team %d, way out %s, %d humans alive, %d of them there", event.GetInt("team"), g_bOpen ? "open" : "closed", humans, Safe(NEAR));
	LogMessage("Escape test: steps: %d by robots in play", g_iRobotSteps);
	g_iRobotSteps = 0;
	g_bOpen = false;
}

public void Event_Start(Event event, const char[] name, bool dontBroadcast)
{
	g_bOpen = false;
	LogMessage("Escape test: a round starts");
}

// What the game has

public Action Command_State(int args)
{
	char tag[24], model[PLATFORM_MAX_PATH], weapons[16];
	GetCmdArg(1, tag, sizeof(tag));
	int resource = GetPlayerResourceEntity();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || GetClientTeam(client) < RED)
		{
			continue;
		}
		GetEntPropString(client, Prop_Data, "m_ModelName", model, sizeof(model));
		weapons[0] = '\0';
		for (int slot = 0; slot < SLOTS; slot++)
		{
			if (GetPlayerWeaponSlot(client, slot) != -1)
			{
				Format(weapons, sizeof(weapons), "%s%d", weapons, slot);
			}
		}
		LogMessage("Escape test: state %s: %N;%s;team %d;alive %d;health %d;most %d;speed %.0f;weapons %s;%s;", tag, client, s_sClasses[ClassOf(client)],
			GetClientTeam(client), IsPlayerAlive(client), GetClientHealth(client),
			resource == -1 ? 0 : GetEntProp(resource, Prop_Send, "m_iMaxHealth", _, client), GetEntPropFloat(client, Prop_Send, "m_flMaxspeed"), weapons, model);
	}
	LogMessage("Escape test: state %s is all", tag);
	return Plugin_Handled;
}

public Action Command_Server(int args)
{
	char tag[24], line[256], value[64];
	GetCmdArg(1, tag, sizeof(tag));
	for (int i = 0; i < sizeof(s_sCvars); i++)
	{
		FindConVar(s_sCvars[i]).GetString(value, sizeof(value));
		Format(line, sizeof(line), "%s%s \"%s\", ", line, s_sCvars[i], value);
	}
	int areas = 0, off = 0, clocks = 0, entity = -1;
	while ((entity = FindEntityByClassname(entity, "trigger_capture_area")) != -1)
	{
		areas++;
		off += GetEntProp(entity, Prop_Data, "m_bDisabled") != 0 ? 1 : 0;
	}
	entity = -1;
	while ((entity = FindEntityByClassname(entity, "team_round_timer")) != -1)
	{
		clocks += GetEntProp(entity, Prop_Send, "m_bTimerPaused") == 0 ? 1 : 0;
	}
	LogMessage("Escape test: server %s: %sareas %d, off %d; clocks that run %d", tag, line, areas, off, clocks);
	return Plugin_Handled;
}

#include "infection-escape/heard.inc"

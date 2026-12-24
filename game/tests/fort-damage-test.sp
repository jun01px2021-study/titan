// Bots of every class hit both forts of the Defend the Fort contract with every weapon, for game/tests/fort-damage.sh
// (titantf/titan#1742). Never on a live server. The damage hook, its log lines and the rules are titan-missions' own
// files; the rest of the plugin is not here, and the forts are made as sidequest-fort.sp makes them. Weapons that are not
// stock (the Huntsman, the Crusader's Crossbow, the Dragon's Fury, the Righteous Bison) are shown by their shots alone.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#include "titan-missions/sidequest-rules.sp"
#include "titan-missions/sidequest-rules-race.sp"
#include "titan-missions/sidequest-fort-rules.sp"

#define FORT_MODEL "models/props_doomsday/power_core_type1b.mdl"
#define FORT_HEALTH 10000000 // nothing falls here: every weapon gets its turn
#define PHASE_SECONDS 6.0
#define GROUPS 3             // bots at a fort at a time: more than three stand inside each other
#define PHASE_SLOTS 2        // after setup and own fort: slots 0, 1 and 2, each for every group
#define PHASE_SHOTS 11       // then the shots of weapons that are not stock, one at a time: they hit each other too
#define PHASES 15

int g_iSqKind = SQ_KIND_FORT;
bool g_bSqRace = true;
bool g_bSqBot[MAXPLAYERS + 1];
bool g_bSqContributor[MAXPLAYERS + 1];
bool g_bSqFortLive;
int g_iSqFortRef[4] = { INVALID_ENT_REFERENCE, ... };
int g_iSqFortMost = FORT_HEALTH;
float g_flSqFortHealth[4];
float g_flSqFortFactor = 1.0;
float g_flSqFortSecondAt[4];
float g_flSqFortSecondHurt[4];
float g_flSqFortHitAt[4];
ConVar g_cvSqFortHitCap;
ConVar g_cvSqFortSecondCap;

int g_iPhase = -1;
int g_iSlot;
int g_iGroup;                // the bots at the forts now, -1 for none
bool g_bAtFort[MAXPLAYERS + 1];
float g_flSpot[4][3];

int SideQuest_Enemy(int team) { return team == SQ_TEAM_RED ? SQ_TEAM_BLU : SQ_TEAM_RED; }
void SideQuest_TeamLabel(int team, char[] out, int maxlen) { strcopy(out, maxlen, team == SQ_TEAM_BLU ? "BLU" : "RED"); }
void Titan_PrintPlain(int client, const char[] format, any ...)
{
	char buffer[254];
	VFormat(buffer, sizeof(buffer), format, 3);
	LogMessage("Fort test: told %N: %s", client, buffer);
}

#include "titan-missions/sidequest-fort-hits.sp"

public Plugin myinfo = { name = "fort damage test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

public void OnPluginStart()
{
	g_cvSqFortHitCap = CreateConVar("titan_sidequests_fort_hit_cap", "0", "No cap in this test.");
	g_cvSqFortSecondCap = CreateConVar("titan_sidequests_fort_damage_cap", "0", "No cap in this test.");
	RegServerCmd("fort_test", Command_Test);
}

public void OnMapStart()
{
	PrecacheModel(FORT_MODEL, true);
	SideQuestFortHits_OnMapStart();
}

public void OnConfigsExecuted()
{
	LogMessage("Fort test: ready");
}

/** The floor under `at`; false when there is none near. */
bool Floor(const float at[3], float out[3])
{
	float from[3], to[3];
	from = at;
	from[2] += 100.0;
	to = at;
	to[2] -= 100.0;
	TR_TraceRayFilter(from, to, MASK_PLAYERSOLID, RayType_EndPoint, Trace_World);
	if (!TR_DidHit() || TR_StartSolid())
	{
		return false;
	}
	TR_GetEndPosition(out);
	return true;
}

public bool Trace_World(int entity, int mask) { return entity == 0; }

/** A flat open place for a fort and nine bots around it, `apart` from `other`. */
bool Spot(const float near[3], const float other[3], float out[3])
{
	float at[3], side[3], edge[3], eye[3];
	for (int i = 0; i < 4000; i++)
	{
		at[0] = near[0] + GetRandomFloat(-1800.0, 1800.0);
		at[1] = near[1] + GetRandomFloat(-1800.0, 1800.0);
		at[2] = near[2] + GetRandomFloat(-200.0, 200.0);
		if (GetVectorDistance(at, other) < 900.0 || !Floor(at, out))
		{
			continue;
		}
		bool flat = true;
		eye = out;
		eye[2] += 60.0;
		for (int turn = 0; turn < 12 && flat; turn++)
		{
			side[0] = out[0] + Cosine(DegToRad(30.0 * turn)) * 150.0;
			side[1] = out[1] + Sine(DegToRad(30.0 * turn)) * 150.0;
			side[2] = out[2];
			flat = Floor(side, edge) && FloatAbs(edge[2] - out[2]) < 8.0;
			if (flat)
			{
				side[2] += 60.0;
				TR_TraceRayFilter(eye, side, MASK_PLAYERSOLID, RayType_EndPoint, Trace_World);
				flat = !TR_DidHit();
			}
		}
		if (flat)
		{
			return true;
		}
	}
	return false;
}

bool Fort(int team)
{
	int fort = CreateEntityByName("prop_dynamic_override");
	DispatchKeyValue(fort, "model", FORT_MODEL);
	DispatchKeyValue(fort, "solid", "6");
	TeleportEntity(fort, g_flSpot[team], NULL_VECTOR, NULL_VECTOR);
	if (!DispatchSpawn(fort))
	{
		return false;
	}
	SideQuestFortHits_Hook(fort);
	g_iSqFortRef[team] = EntIndexToEntRef(fort);
	g_flSqFortHealth[team] = float(FORT_HEALTH);
	SideQuestFortHits_Reset(team);
	return true;
}

public Action Command_Test(int args)
{
	int point = FindEntityByClassname(-1, "team_control_point");
	float near[3];
	if (point != -1)
	{
		GetEntPropVector(point, Prop_Data, "m_vecAbsOrigin", near);
	}
	if (!Spot(near, { 99999.0, 0.0, 0.0 }, g_flSpot[SQ_TEAM_RED]) || !Spot(near, g_flSpot[SQ_TEAM_RED], g_flSpot[SQ_TEAM_BLU])
		|| !Fort(SQ_TEAM_RED) || !Fort(SQ_TEAM_BLU))
	{
		LogMessage("Fort test: no place for the forts");
		return Plugin_Handled;
	}
	LogMessage("Fort test: forts placed, round state %d", GameRules_GetRoundState());
	g_iPhase = -1;
	Timer_Phase(null);
	CreateTimer(PHASE_SECONDS, Timer_Phase, _, TIMER_REPEAT);
	return Plugin_Handled;
}

public void OnEntityCreated(int entity, const char[] classname)
{
	SideQuestFortHits_OnEntityCreated(entity, classname);
}

/** What a test shot touches, for a weapon that does no damage. */
public Action Shot_StartTouch(int shot, int other)
{
	char kind[40], name[40];
	float at[3];
	GetEntityClassname(shot, kind, sizeof(kind));
	GetEntityClassname(other, name, sizeof(name));
	GetEntPropVector(shot, Prop_Data, "m_vecAbsOrigin", at);
	LogMessage("Fort test: %s touches %d %s at %.0f %.0f %.0f", kind, other, name, at[0], at[1], at[2]);
	return Plugin_Continue;
}

public Action Timer_ShotAt(Handle timer, int ref)
{
	int shot = EntRefToEntIndex(ref);
	if (shot == INVALID_ENT_REFERENCE)
	{
		return Plugin_Stop;
	}
	char kind[40];
	float at[3], speed[3];
	GetEntityClassname(shot, kind, sizeof(kind));
	GetEntPropVector(shot, Prop_Data, "m_vecAbsOrigin", at);
	GetEntPropVector(shot, Prop_Data, "m_vecAbsVelocity", speed);
	LogMessage("Fort test: %s still there at %.0f %.0f %.0f, speed %.0f, move type %d, solid flags %d", kind, at[0], at[1], at[2],
		GetVectorLength(speed), GetEntityMoveType(shot), GetEntProp(shot, Prop_Send, "m_usSolidFlags"));
	return Plugin_Stop;
}

/** For each bot, in the middle of a phase: what its weapon does and what is in front of it. */
public Action Timer_Look(Handle timer)
{
	float eye[3], angles[3], to[3], end[3];
	static const float mins[3] = { -18.0, -18.0, -18.0 };
	static const float maxs[3] = { 18.0, 18.0, 18.0 };
	char name[40], line[40], hull[40];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || GetClientTeam(client) != SQ_TEAM_RED || !g_bAtFort[client])
		{
			continue;
		}
		int weapon = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
		strcopy(name, sizeof(name), "no weapon");
		int state = -1;
		if (weapon > MaxClients)
		{
			GetEntityClassname(weapon, name, sizeof(name));
			state = HasEntProp(weapon, Prop_Send, "m_iWeaponState") ? GetEntProp(weapon, Prop_Send, "m_iWeaponState") : -1;
		}
		GetClientEyePosition(client, eye);
		GetClientEyeAngles(client, angles);
		GetAngleVectors(angles, to, NULL_VECTOR, NULL_VECTOR);
		ScaleVector(to, 330.0);
		AddVectors(eye, to, to);
		TR_TraceRayFilter(eye, to, MASK_SOLID, RayType_EndPoint, Trace_NotSelf, client);
		HitName(line, sizeof(line));
		TR_GetEndPosition(end);
		float far = GetVectorDistance(eye, end);
		TR_TraceHullFilter(eye, to, mins, maxs, MASK_SOLID, Trace_NotSelf, client);
		HitName(hull, sizeof(hull));
		TR_GetEndPosition(end);
		LogMessage("Fort test: phase %d, class %d, alive %d, %s state %d, ammo %d, buttons %d, eyes %.0f up, pitch %.0f: line %s at %.0f, hull %s at %.0f",
			g_iPhase, TF2_GetPlayerClass(client), IsPlayerAlive(client), name, state, GetEntProp(client, Prop_Data, "m_iAmmo", _, 1),
			GetClientButtons(client), eye[2] - g_flSpot[SQ_TEAM_BLU][2], angles[0], line, far, hull, GetVectorDistance(eye, end));
	}
	return Plugin_Stop;
}

public bool Trace_NotSelf(int entity, int mask, int self) { return entity != self; }

void HitName(char[] out, int maxlen)
{
	int hit = TR_DidHit() ? TR_GetEntityIndex() : -1;
	if (hit < 0)
	{
		strcopy(out, maxlen, "nothing");
	}
	else if (hit > 0 && (hit == EntRefToEntIndex(g_iSqFortRef[SQ_TEAM_RED]) || hit == EntRefToEntIndex(g_iSqFortRef[SQ_TEAM_BLU])))
	{
		strcopy(out, maxlen, "fort");
	}
	else
	{
		GetEntityClassname(hit, out, maxlen);
	}
}

/** A shot of `team`, alone, 150 from the enemy's fort, straight at it. */
void Shoot(int team, const char[] kind)
{
	int owner = 0;
	for (int client = 1; client <= MaxClients && owner == 0; client++)
	{
		owner = IsClientInGame(client) && GetClientTeam(client) == team ? client : 0;
	}
	int shot = owner != 0 ? CreateEntityByName(kind) : -1;
	if (shot == -1)
	{
		LogMessage("Fort test: no %s", kind);
		return;
	}
	float at[3], speed[3], angles[3];
	float turn = DegToRad(20.0);
	at = g_flSpot[SideQuest_Enemy(team)];
	at[0] += Cosine(turn) * 150.0;
	at[1] += Sine(turn) * 150.0;
	at[2] += 60.0;
	speed[0] = Cosine(turn) * -1500.0;
	speed[1] = Sine(turn) * -1500.0;
	GetVectorAngles(speed, angles);
	SetEntPropEnt(shot, Prop_Send, "m_hOwnerEntity", owner);
	SetEntProp(shot, Prop_Send, "m_iTeamNum", team);
	// In place before it spawns, as TF2 does it: a fireball ends 500 from where it spawned.
	TeleportEntity(shot, at, angles, speed);
	DispatchSpawn(shot);
	if (HasEntProp(shot, Prop_Send, "m_iDeflected"))
	{
		SetEntDataFloat(shot, GetEntSendPropOffs(shot, "m_iDeflected", true) + 4, 60.0);
	}
	SDKHook(shot, SDKHook_StartTouch, Shot_StartTouch);
	if (!StrEqual(kind, "tf_projectile_balloffire")) // it took its own speed, TF2's, when it spawned
	{
		TeleportEntity(shot, at, angles, speed);
	}
	CreateTimer(0.5, Timer_ShotAt, EntIndexToEntRef(shot));
	float to[3];
	to = g_flSpot[SideQuest_Enemy(team)];
	to[2] = at[2];
	TR_ClipRayToEntity(at, to, MASK_SOLID, RayType_EndPoint, EntRefToEntIndex(g_iSqFortRef[SideQuest_Enemy(team)]));
	LogMessage("Fort test: %s starts at %.0f %.0f %.0f, the fort %s on its way at %.0f of 150", kind, at[0], at[1], at[2],
		TR_DidHit() ? "is" : "is not", TR_GetFraction() * 150.0);
}

void SwapForts()
{
	int ref = g_iSqFortRef[SQ_TEAM_RED];
	g_iSqFortRef[SQ_TEAM_RED] = g_iSqFortRef[SQ_TEAM_BLU];
	g_iSqFortRef[SQ_TEAM_BLU] = ref;
}

public bool Trace_NoPlayer(int entity, int mask) { return entity == 0 || entity > MaxClients; }

/** Names the bots that do not look at a fort: what they shoot proves nothing. */
void CheckAim()
{
	float eye[3], angles[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || GetClientTeam(client) < SQ_TEAM_RED || !g_bAtFort[client])
		{
			continue;
		}
		GetClientEyePosition(client, eye);
		GetClientEyeAngles(client, angles);
		TR_TraceRayFilter(eye, angles, MASK_SHOT, RayType_Infinite, Trace_NoPlayer);
		int hit = TR_DidHit() ? TR_GetEntityIndex() : 0;
		if (hit <= 0 || (hit != EntRefToEntIndex(g_iSqFortRef[SQ_TEAM_RED]) && hit != EntRefToEntIndex(g_iSqFortRef[SQ_TEAM_BLU])))
		{
			LogMessage("Fort test: phase %d, %N (class %d, team %d, alive %d) does not aim at a fort", g_iPhase, client,
				TF2_GetPlayerClass(client), GetClientTeam(client), IsPlayerAlive(client));
		}
	}
}

public Action Timer_Phase(Handle timer)
{
	if (g_iPhase >= 0)
	{
		CheckAim();
	}
	g_iPhase++;
	if (g_iPhase == 1 || g_iPhase == 2)
	{
		SwapForts(); // phase 1: each bot stands at its own team's fort
	}
	if (g_iPhase >= PHASES)
	{
		SideQuestFortHits_Tick(SQ_TEAM_RED);
		SideQuestFortHits_Tick(SQ_TEAM_BLU);
		SideQuestFortHits_Report(SQ_TEAM_RED);
		SideQuestFortHits_Report(SQ_TEAM_BLU);
		LogMessage("Fort test: done");
		g_iPhase = -1;
		return Plugin_Stop;
	}
	static const char shots[][] = { "tf_projectile_arrow", "tf_projectile_healing_bolt", "tf_projectile_balloffire", "tf_projectile_energy_ring" };
	g_bSqFortLive = g_iPhase > 0;
	g_iSlot = g_iPhase < PHASE_SLOTS || g_iPhase >= PHASE_SHOTS ? 0 : (g_iPhase - PHASE_SLOTS) / GROUPS;
	g_iGroup = g_iPhase < PHASE_SLOTS ? 0 : g_iPhase >= PHASE_SHOTS ? -1 : (g_iPhase - PHASE_SLOTS) % GROUPS;
	int count[4];
	for (int client = 1; client <= MaxClients; client++)
	{
		g_bAtFort[client] = false;
		if (IsClientInGame(client) && GetClientTeam(client) >= SQ_TEAM_RED)
		{
			Place(client, count[GetClientTeam(client)]++);
		}
	}
	LogMessage("Fort test: phase %d, slot %d, group %d, with %d RED and %d BLU bots", g_iPhase, g_iSlot, g_iGroup, count[SQ_TEAM_RED],
		count[SQ_TEAM_BLU]);
	if (g_iPhase >= PHASE_SHOTS)
	{
		Shoot(SQ_TEAM_RED, shots[g_iPhase - PHASE_SHOTS]);
		Shoot(SQ_TEAM_BLU, shots[g_iPhase - PHASE_SHOTS]);
		return Plugin_Continue;
	}
	CreateTimer(PHASE_SECONDS / 2.0, Timer_Look, _, TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Continue;
}

/**
 * A bot of this phase's group on its feet at the enemy's fort, in reach of a melee weapon, with only the weapon of this
 * phase. The others wait high above, away from every shot, and do nothing.
 */
void Place(int client, int index)
{
	if (!IsPlayerAlive(client))
	{
		TF2_RespawnPlayer(client);
	}
	TF2_RegeneratePlayer(client);
	for (int slot = 0; slot < 6; slot++)
	{
		if (slot != g_iSlot)
		{
			TF2_RemoveWeaponSlot(client, slot);
		}
	}
	int weapon = GetPlayerWeaponSlot(client, g_iSlot);
	if (weapon > MaxClients)
	{
		SetEntPropEnt(client, Prop_Send, "m_hActiveWeapon", weapon);
	}
	int team = SideQuest_Enemy(GetClientTeam(client));
	float turn = DegToRad(360.0 / GROUPS * (index % GROUPS));
	float from[3], to[3], at[3];
	SetEntityMoveType(client, MOVETYPE_NONE);
	SetEntProp(client, Prop_Data, "m_takedamage", 0);
	if (index / GROUPS != g_iGroup)
	{
		at = g_flSpot[team];
		at[2] += 500.0 + 100.0 * index;
		TeleportEntity(client, at, NULL_VECTOR, { 0.0, 0.0, 0.0 });
		return;
	}
	g_bAtFort[client] = true;
	to = g_flSpot[team];
	float view[3];
	GetEntPropVector(client, Prop_Data, "m_vecViewOffset", view);
	to[2] += view[2]; // the fort is not as wide at every height: in reach where the eyes are
	from[0] = to[0] + Cosine(turn) * 400.0;
	from[1] = to[1] + Sine(turn) * 400.0;
	from[2] = to[2];
	int fort = EntRefToEntIndex(g_iPhase == 1 ? g_iSqFortRef[SideQuest_Enemy(team)] : g_iSqFortRef[team]);
	TR_ClipRayToEntity(from, to, MASK_SHOT, RayType_EndPoint, fort);
	TR_GetEndPosition(at);
	// A flamethrower does not burn with its muzzle in a prop: TF2 looks for one between the eyes and the muzzle.
	float apart = g_iSlot == 0 && TF2_GetPlayerClass(client) == TFClass_Pyro ? 100.0 : 32.0;
	at[0] += Cosine(turn) * apart;
	at[1] += Sine(turn) * apart;
	at[2] = g_flSpot[team][2]; // the bot looks along this same level line (OnPlayerRunCmd)
	TeleportEntity(client, at, NULL_VECTOR, { 0.0, 0.0, 0.0 });
}

public Action OnPlayerRunCmd(int client, int &buttons, int &impulse, float vel[3], float angles[3], int &weapon)
{
	if (g_iPhase < 0 || GetClientTeam(client) < SQ_TEAM_RED || !IsPlayerAlive(client))
	{
		return Plugin_Continue;
	}
	if (!g_bAtFort[client])
	{
		buttons = 0;
		return Plugin_Changed;
	}
	float eye[3], to[3];
	GetClientEyePosition(client, eye);
	to = g_flSpot[SideQuest_Enemy(GetClientTeam(client))];
	to[2] = eye[2]; // level, the line Place() measured: a melee weapon reaches the fort
	SubtractVectors(to, eye, to);
	GetVectorAngles(to, angles);
	if (g_iSlot == 0 && TF2_GetPlayerClass(client) == TFClass_DemoMan)
	{
		angles[0] = 60.0; // a grenade bounces off a fort: at its foot it stays there until it goes off
	}
	TeleportEntity(client, NULL_VECTOR, angles, NULL_VECTOR); // a bot shoots where its own head looks, not where the command says
	vel[0] = 0.0;
	vel[1] = 0.0;
	vel[2] = 0.0;
	impulse = 0;
	weapon = 0;
	buttons = IN_ATTACK;
	if (g_iSlot == 1 && TF2_GetPlayerClass(client) == TFClass_DemoMan)
	{
		// The sticky launcher shoots when the button is let go; its bombs go off with the second button.
		float beat = GetGameTime() - RoundToFloor(GetGameTime() / 1.2) * 1.2;
		buttons = beat < 0.3 ? IN_ATTACK : beat > 1.1 ? IN_ATTACK2 : 0;
	}
	return Plugin_Changed;
}

// Runs titan-cosmetics/ragdolls.sp itself on bots dressed as every kind of
// robot, for game/tests/ragdolls.sh (titantf/titan#1654). Never on a live
// server. The rest of titan-cosmetics is not here: no API, no skins, no cheats.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#include <titan/common/entity>
#include <titan/common/ragdoll>
#include <titan/giant>

#define TITAN_CHEATS_LIBRARY "titan-cheats"

bool g_bApi;
bool Cosmetics_IsHuman(int client) { return IsClientInGame(client) && !IsFakeClient(client); }
bool SkinApply_LeavesStatue(int client) { return client < 0; }
bool TitanCheats_GoldenBodies(int client) { return client < 0; }
bool TitanAPI_GetString(int client, const char[] path, char[] value, int size) { return client < 0 && strcopy(value, size, path) > 0; }

#include "titan-cosmetics/ragdolls.sp"
#include "titan-cosmetics/bodies_off.sp"

public Plugin myinfo = { name = "ragdoll test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

/** Rounds of `sm_ragdoll_check`: 10 looks, each by its own slot, by a killer's and without damage. */
#define ROUNDS 30

/** Small robots, then giants and the Sentry Buster, then a boss. */
static const char s_Robots[][] =
{
	"bot_scout", "bot_soldier", "bot_pyro", "bot_demo", "bot_heavy", "bot_engineer", "bot_medic", "bot_sniper", "bot_spy",
	"bot_scout_boss", "bot_soldier_boss", "bot_pyro_boss", "bot_demo_boss", "bot_heavy_boss", "bot_sentry_buster",
	"bot_medic", "bot_heavy_boss"
};
#define FIRST_GIANT 9
#define BOSS (sizeof(s_Robots) - 1)
static const TFClassType s_Class[] =
{
	TFClass_Scout, TFClass_Soldier, TFClass_Pyro, TFClass_DemoMan, TFClass_Heavy, TFClass_Engineer, TFClass_Medic, TFClass_Sniper, TFClass_Spy,
	TFClass_Scout, TFClass_Soldier, TFClass_Pyro, TFClass_DemoMan, TFClass_Heavy, TFClass_DemoMan, TFClass_Medic, TFClass_Heavy
};

int g_iRound;

/** Half of the bots count as players with body physics off (#1946). What the game asked and was told, per half. */
bool g_bHide;
int g_iAsked[2], g_iSent[2], g_iForced;

public void OnPluginStart()
{
	Ragdolls_Init();
	BodiesOff_Init();
	HookEvent("player_death", Event_Death);
	RegServerCmd("ragdoll_test", Command_Test);
	RegServerCmd("ragdoll_parts", Command_Parts);
	RegServerCmd("ragdoll_bodies_off", Command_BodiesOff);
	RegServerCmd("ragdoll_bodies_hidden", Command_BodiesHidden);
}

public void OnMapStart()
{
	char path[PLATFORM_MAX_PATH];
	for (int i = 0; i < sizeof(s_Robots); i++)
	{
		Model(i, path);
		PrecacheModel(path);
	}
}

public void OnClientPutInServer(int client) { Ragdolls_OnClient(client); BodiesOff_OnClient(client); }
public void OnClientDisconnect(int client) { Ragdolls_Reset(client); }

void Model(int robot, char path[PLATFORM_MAX_PATH])
{
	bool buster = StrEqual(s_Robots[robot], TITAN_BUSTER_MODEL); // it lies in the Demoman's folder
	FormatEx(path, sizeof(path), "models/bots/%s/%s.mdl", s_Robots[buster ? 3 : robot][4], s_Robots[robot]);
}

public void Event_Death(Event event, const char[] name, bool dontBroadcast)
{
	int victim = GetClientOfUserId(event.GetInt("userid"));
	if (!BodiesOff_OnDeath(victim))
	{
		Ragdolls_OnDeath(victim, GetClientOfUserId(event.GetInt("attacker")), (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER) != 0);
	}
}

/** From now on as on a Machine Attacks map (#1453). */
public Action Command_BodiesOff(int args)
{
	BodiesOff_Set(true);
	return Plugin_Handled;
}

/** From now on every second bot is a player with body physics off, and the server makes packets for bots too. */
public Action Command_BodiesHidden(int args)
{
	ConVar stress = FindConVar("sv_stressbots");
	if (stress == null)
	{
		LogMessage("Bodies hidden: no sv_stressbots in this game.");
		return Plugin_Handled;
	}
	stress.IntValue = 1;
	g_bHide = true;
	for (int client = 2; client <= MaxClients; client += 2)
	{
		if (IsClientInGame(client))
		{
			BodiesHidden_Answer(client, true);
		}
	}
	return Plugin_Handled;
}

public void OnEntityCreated(int entity, const char[] classname)
{
	BodiesHidden_OnCreated(entity, classname);
	if (g_bHide && StrEqual(classname, "tf_ragdoll"))
	{
		SDKHook(entity, SDKHook_SetTransmit, Test_Transmit);
	}
}

/** Counts what the plugin's own hook answers for each half of the bots. */
public Action Test_Transmit(int body, int client)
{
	if (GetEntProp(body, Prop_Send, "m_bGib") == 0)
	{
		int half = client % 2;
		g_iAsked[half]++;
		g_iSent[half] += Hook_BodyTransmit(body, client) == Plugin_Continue ? 1 : 0;
	}
	return Plugin_Continue;
}

/** Whole bodies that the game would send without asking the hook. */
int ForcedBodies()
{
	int count = 0, body = -1;
	while ((body = FindEntityByClassname(body, "tf_ragdoll")) != -1)
	{
		count += GetEntProp(body, Prop_Send, "m_bGib") == 0 && (GetEdictFlags(body) & FL_EDICT_ALWAYS) != 0 ? 1 : 0;
	}
	return count;
}

/** Whole bodies on the server that are not on their way out (EFL_KILLME). */
int WholeBodies()
{
	int count = 0, body = -1;
	while ((body = FindEntityByClassname(body, "tf_ragdoll")) != -1)
	{
		count += GetEntProp(body, Prop_Send, "m_bGib") == 0 && (GetEntProp(body, Prop_Data, "m_iEFlags") & 1) == 0 ? 1 : 0;
	}
	return count;
}

public Action Timer_Bodies(Handle timer, int now)
{
	LogMessage("Whole bodies: %d at the deaths, %d after.", now, WholeBodies());
	if (g_bHide)
	{
		LogMessage("Bodies hidden: %d forced; physics off %d asked %d sent; others %d asked %d sent.",
			g_iForced, g_iAsked[0], g_iSent[0], g_iAsked[1], g_iSent[1]);
	}
	return Plugin_Stop;
}

/** What the plugin reads of every robot's model, and whether Seek works on a packed file. */
public Action Command_Parts(int args)
{
	char path[PLATFORM_MAX_PATH];
	for (int i = 0; i < sizeof(s_Robots); i++)
	{
		Model(i, path);
		TitanRagdollParts parts;
		Titan_ReadRagdollParts(path, parts);
		LogMessage("Ragdoll parts: %s: %d solids, pieces %d, head %d.", s_Robots[i], parts.solids, parts.pieces, parts.head);
	}
	ReplaceString(path, sizeof(path), ".mdl", ".phy", false);
	File file = OpenFile(path, "rb", true);
	int header = -1, id = -1, solids = -1;
	bool read = file != null && file.ReadInt32(header) && file.ReadInt32(id) && file.ReadInt32(solids);
	LogMessage("Ragdoll file: %s, open %d, read %d (%d %d %d), seek %d.", path, file != null, read, header, id, solids,
		file != null && file.Seek(16, SEEK_SET));
	delete file;
	LogMessage("Ragdoll parts: end.");
	return Plugin_Handled;
}

public Action Command_Test(int args)
{
	g_iRound = 0;
	CreateTimer(1.5, Timer_Round, _, TIMER_REPEAT);
	return Plugin_Handled;
}

public Action Timer_Round(Handle timer)
{
	if (g_iRound++ >= ROUNDS)
	{
		LogMessage("Ragdoll test: done.");
		return Plugin_Stop;
	}
	int robot = -1; // the first bot stays a RED player, the enemy of the others
	for (int client = 1; client <= MaxClients && robot < sizeof(s_Robots); client++)
	{
		if (IsClientInGame(client) && IsFakeClient(client) && !IsClientSourceTV(client))
		{
			Dress(client, robot++);
		}
	}
	CreateTimer(0.3, Timer_Check);
	return Plugin_Continue;
}

public Action Timer_Check(Handle timer)
{
	// A robot in its own spawn room cannot be hurt, and the game puts that back all the time.
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && IsPlayerAlive(client))
		{
			TF2_RemoveCondition(client, TFCond_UberchargedHidden);
			TF2_RemoveCondition(client, TFCond_Ubercharged);
		}
	}
	g_iAsked[0] = g_iAsked[1] = g_iSent[0] = g_iSent[1] = 0;
	ServerCommand("sm_ragdoll_check");
	ServerExecute();
	g_iForced = ForcedBodies();
	CreateTimer(0.25, Timer_Bodies, WholeBodies());
	return Plugin_Stop;
}

void Dress(int client, int robot)
{
	int team = robot == -1 ? 2 : 3;
	if (GetClientTeam(client) != team)
	{
		ChangeClientTeam(client, team);
	}
	TF2_SetPlayerClass(client, robot == -1 ? TFClass_Heavy : s_Class[robot]);
	TF2_RespawnPlayer(client);
	if (robot == -1)
	{
		return;
	}
	char path[PLATFORM_MAX_PATH];
	Model(robot, path);
	SetVariantString(path);
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
	SetEntProp(client, Prop_Send, "m_bIsMiniBoss", robot >= FIRST_GIANT);
	SetEntProp(client, Prop_Send, "m_bUseBossHealthBar", robot == BOSS);
	SetVariantString(robot == BOSS ? "1.9" : robot >= FIRST_GIANT ? "1.75" : "1");
	AcceptEntityInput(client, "SetModelScale");
}

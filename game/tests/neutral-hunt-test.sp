// Watches neutral robots of the real titan-legends on a real TF2 server, for game/tests/neutral-hunt.sh
// (titantf/titan#1960). Never on a live server. `ht_visit <seconds> <class 1-9>...` brings one guest robot for each
// class and says after that long what each did: this plugin measures it itself, so it can do so with the hunt off too.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2_stocks>
#include <titan/legends>

#define STEP 0.25
#define NEAR 300.0

float g_fSeconds;                     // of a visit
int g_iAsked, g_iDone;
bool g_bOut[MAXPLAYERS + 1];
float g_fSince[MAXPLAYERS + 1], g_fLast[MAXPLAYERS + 1][3], g_fMoved[MAXPLAYERS + 1];
int g_iClass[MAXPLAYERS + 1], g_iSteps[MAXPLAYERS + 1], g_iByObjective[MAXPLAYERS + 1], g_iStill[MAXPLAYERS + 1], g_iSeen[MAXPLAYERS + 1];
int g_iDamage[MAXPLAYERS + 1][2], g_iKills[MAXPLAYERS + 1];
float g_fNextStep, g_fNextClock;
float g_fFrameAt, g_fWorst;           // server frames since ht_visit
int g_iFrames, g_iLate;

public Plugin myinfo = { name = "neutral hunt test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

public void OnPluginStart()
{
	RegServerCmd("ht_visit", Command_Visit);
	HookEvent("player_hurt", Event_Hurt);
	HookEvent("player_death", Event_Death);
	LogMessage("HT loaded");
}

public Action Command_Visit(int args)
{
	g_fSeconds = GetCmdArgFloat(1);
	g_iAsked = 0;
	g_iDone = 0;
	g_iFrames = 0;
	g_iLate = 0;
	g_fWorst = 0.0;
	for (int i = 2; i <= args; i++)
	{
		char reason[96];
		if (TitanLegends_AddGuest(GetCmdArgInt(i), GetCmdArgInt(i), reason, sizeof(reason)))
		{
			g_iAsked++;
		}
		else
		{
			LogMessage("HT refused: %s", reason);
		}
	}
	return Plugin_Handled;
}

public void TitanLegends_OnGuestSpawned(int client, int tag)
{
	g_bOut[client] = true;
	g_iClass[client] = tag;
	g_fSince[client] = GetGameTime();
	GetClientAbsOrigin(client, g_fLast[client]);
	g_fMoved[client] = 0.0;
	g_iSteps[client] = 0;
	g_iByObjective[client] = 0;
	g_iStill[client] = 0;
	g_iSeen[client] = 0;
	g_iDamage[client][0] = 0;
	g_iDamage[client][1] = 0;
	g_iKills[client] = 0;
	SDKHook(client, SDKHook_OnTakeDamage, OnRobotDamage);
	LogMessage("HT out: class %d", tag);
}

/** It stays the whole visit: a hit is felt, but takes nearly nothing. */
public Action OnRobotDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	SetEntityHealth(victim, 500);
	damage = 1.0;
	return Plugin_Changed;
}

public void Event_Hurt(Event event, const char[] name, bool dontBroadcast)
{
	int attacker = GetClientOfUserId(event.GetInt("attacker")), victim = GetClientOfUserId(event.GetInt("userid"));
	if (attacker != 0 && victim != 0 && attacker != victim && g_bOut[attacker] && GetClientTeam(victim) >= 2)
	{
		g_iDamage[attacker][GetClientTeam(victim) - 2] += event.GetInt("damageamount");
	}
}

public void Event_Death(Event event, const char[] name, bool dontBroadcast)
{
	int attacker = GetClientOfUserId(event.GetInt("attacker")), victim = GetClientOfUserId(event.GetInt("userid"));
	if (attacker != 0 && attacker != victim && g_bOut[attacker])
	{
		g_iKills[attacker]++;
	}
	if (victim != 0 && g_bOut[victim])
	{
		Finish(victim, "died");
	}
}

public void OnClientDisconnect(int client)
{
	if (g_bOut[client])
	{
		Finish(client, "left");
	}
}

public void OnGameFrame()
{
	float real = GetEngineTime();
	float gap = real - g_fFrameAt;
	g_fFrameAt = real;
	g_iFrames++;
	g_iLate += gap > GetTickInterval() * 1.5 ? 1 : 0;
	g_fWorst = g_iFrames > 1 && gap > g_fWorst ? gap : g_fWorst;

	float now = GetGameTime();
	if (now >= g_fNextClock || g_fNextClock - now > 20.0)
	{
		g_fNextClock = now + 10.0;
		KeepRound();
	}
	if (now < g_fNextStep && g_fNextStep - now < 1.0)
	{
		return;
	}
	g_fNextStep = now + STEP;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_bOut[client] && IsClientInGame(client) && IsPlayerAlive(client))
		{
			Watch(client, now);
		}
	}
}

/** No round is won in a visit: a guest leaves at the end of a round. */
void KeepRound()
{
	char map[64], name[64];
	GetCurrentMap(map, sizeof(map));
	if (StrContains(map, "koth_") != 0)
	{
		return;
	}
	int timer = -1;
	while ((timer = FindEntityByClassname(timer, "team_round_timer")) != -1)
	{
		GetEntPropString(timer, Prop_Data, "m_iName", name, sizeof(name));
		if (StrContains(name, "koth_timer") != -1)
		{
			SetVariantInt(170);
			AcceptEntityInput(timer, "SetTime");
		}
	}
}

void Watch(int client, float now)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	float moved = GetVectorDistance(pos, g_fLast[client]);
	g_fLast[client] = pos;
	g_iSteps[client]++;
	if (moved < 600.0) // a teleport is no walk
	{
		g_fMoved[client] += moved;
	}
	if (SeesPlayer(client))
	{
		g_iSeen[client]++;
	}
	else
	{
		g_iStill[client] += moved < 10.0 ? 1 : 0;
		g_iByObjective[client] += ByObjective(pos) ? 1 : 0;
	}
	if (now - g_fSince[client] >= g_fSeconds)
	{
		Finish(client, "full");
		TitanLegends_RemoveGuest(client, "the test is over");
	}
}

bool SeesPlayer(int client)
{
	float eyes[3], at[3];
	GetClientEyePosition(client, eyes);
	for (int other = 1; other <= MaxClients; other++)
	{
		if (other == client || g_bOut[other] || !IsClientInGame(other) || !IsPlayerAlive(other))
		{
			continue;
		}
		GetClientEyePosition(other, at);
		TR_TraceRayFilter(eyes, at, MASK_VISIBLE, RayType_EndPoint, OnlyWorld);
		if (!TR_DidHit())
		{
			return true;
		}
	}
	return false;
}

public bool OnlyWorld(int entity, int mask)
{
	return entity == 0 || entity > MaxClients;
}

bool ByObjective(const float pos[3])
{
	static const char names[][] = { "team_control_point", "item_teamflag", "mapobj_cart_dispenser" };
	float at[3];
	for (int i = 0; i < sizeof(names); i++)
	{
		int entity = -1;
		while ((entity = FindEntityByClassname(entity, names[i])) != -1)
		{
			GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", at);
			if (GetVectorDistance(pos, at) < NEAR)
			{
				return true;
			}
		}
	}
	return false;
}

void Finish(int client, const char[] how)
{
	g_bOut[client] = false;
	g_iDone++;
	LogMessage("HT robot class %d %s: seconds %.0f, by an objective with nobody in sight %.1f, still with nobody in sight %.1f, players in sight %.1f, walked %.0f, damage RED %d BLU %d, kills %d",
		g_iClass[client], how, GetGameTime() - g_fSince[client], float(g_iByObjective[client]) * STEP, float(g_iStill[client]) * STEP,
		float(g_iSeen[client]) * STEP, g_fMoved[client], g_iDamage[client][0], g_iDamage[client][1], g_iKills[client]);
	if (g_iDone == g_iAsked)
	{
		LogMessage("HT done: %d robots, %d frames, %d late, the slowest %.1f ms", g_iDone, g_iFrames, g_iLate, g_fWorst * 1000.0);
	}
}

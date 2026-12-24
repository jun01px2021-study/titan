// Watches the escort contract of the real titan-missions on a real TF2 server full of bots, for
// game/tests/contract-bots.sh (titantf/titan#1960). Never on a live server. It measures by itself, so it can do so with
// titan_sidequests_bots 0 too: who is near the Civilian, who sees it, who hurts it and who stays by the control point.
// It keeps the Civilian alive, so that every walk is a full one. cb_start and cb_done watch the point and the server
// frames of any other contract.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <tf2_stocks>

#define STEP 0.25
#define FOLLOW 350.0 // SQ_ESCORT_FOLLOW: the Civilian walks with a teammate this near
#define POINT 500.0

int g_iCivilian;                  // the contract's fake client, 0 = none now
bool g_bOther;                    // another kind is watched, no Civilian
int g_iTeam, g_iMost;
float g_fSince, g_fWalked, g_fLast[3];
int g_iSteps, g_iNear, g_iSeen, g_iHurt, g_iHurtBy, g_iPoint[2];
bool g_bHurtBy[MAXPLAYERS + 1];
float g_fNextStep, g_fNextClock;
float g_fFrameAt, g_fWorst;       // server frames of this walk
int g_iFrames, g_iLate;

public Plugin myinfo = { name = "contract bots test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

public void OnPluginStart()
{
	HookEvent("player_hurt", Event_Hurt);
	RegServerCmd("cb_start", Command_Start);
	RegServerCmd("cb_done", Command_Done);
	LogMessage("CB loaded");
}

public Action Command_Start(int args)
{
	g_bOther = true;
	Start(0, GetGameTime());
	return Plugin_Handled;
}

public Action Command_Done(int args)
{
	Finish(GetGameTime());
	g_bOther = false;
	return Plugin_Handled;
}

/** The contract's own fake client: no bot of TF2 has such a name. */
bool IsCivilian(int client)
{
	char class[16], name[32];
	return IsClientInGame(client) && IsFakeClient(client) && IsPlayerAlive(client) && GetClientTeam(client) >= 2
		&& GetEntityClassname(client, class, sizeof(class)) && StrEqual(class, "player")
		&& GetClientName(client, name, sizeof(name)) && StrContains(name, "Civilian") != -1;
}

public void Event_Hurt(Event event, const char[] name, bool dontBroadcast)
{
	int victim = GetClientOfUserId(event.GetInt("userid")), attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (victim == 0 || victim != g_iCivilian || attacker == 0 || attacker == victim)
	{
		return;
	}
	g_iHurt += event.GetInt("damageamount");
	g_iHurtBy += g_bHurtBy[attacker] ? 0 : 1;
	g_bHurtBy[attacker] = true;
	SetEntityHealth(victim, g_iMost);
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
	if (g_iCivilian != 0 && !IsCivilian(g_iCivilian))
	{
		Finish(now);
	}
	for (int client = 1; client <= MaxClients && g_iCivilian == 0 && !g_bOther; client++)
	{
		if (IsCivilian(client))
		{
			Start(client, now);
		}
	}
	if (g_iCivilian != 0 || g_bOther)
	{
		Watch();
	}
}

/** No round is won in a contract: it would end it. */
void KeepRound()
{
	char name[64];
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

void Start(int client, float now)
{
	g_iCivilian = client;
	g_iTeam = client != 0 ? GetClientTeam(client) : 0;
	g_iMost = client != 0 ? GetClientHealth(client) : 0;
	g_fSince = now;
	g_fWalked = 0.0;
	if (client != 0)
	{
		GetClientAbsOrigin(client, g_fLast);
	}
	g_iSteps = 0;
	g_iNear = 0;
	g_iSeen = 0;
	g_iHurt = 0;
	g_iHurtBy = 0;
	g_iPoint[0] = 0;
	g_iPoint[1] = 0;
	g_iFrames = 0;
	g_iLate = 0;
	g_fWorst = 0.0;
	for (int i = 0; i <= MAXPLAYERS; i++)
	{
		g_bHurtBy[i] = false;
	}
	LogMessage("CB start: team %d, %d health", g_iTeam, g_iMost);
}

void Watch()
{
	float at[3], pos[3];
	at = g_fLast;
	if (g_iCivilian != 0)
	{
		GetClientAbsOrigin(g_iCivilian, at);
	}
	float moved = GetVectorDistance(at, g_fLast);
	g_fLast = at;
	g_fWalked += moved < 300.0 ? moved : 0.0; // more is a teleport
	g_iSteps++;
	bool seen, point[2];
	int near;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (client == g_iCivilian || !IsClientInGame(client) || !IsPlayerAlive(client) || GetClientTeam(client) < 2)
		{
			continue;
		}
		GetClientAbsOrigin(client, pos);
		if (g_iCivilian != 0 && GetClientTeam(client) == g_iTeam)
		{
			near += GetVectorDistance(pos, at) <= FOLLOW ? 1 : 0;
		}
		else if (g_iCivilian != 0)
		{
			seen = seen || Sees(client);
		}
		point[GetClientTeam(client) - 2] = point[GetClientTeam(client) - 2] || ByPoint(pos);
	}
	g_iNear += near;
	g_iSeen += seen ? 1 : 0;
	g_iPoint[0] += point[0] ? 1 : 0;
	g_iPoint[1] += point[1] ? 1 : 0;
}

bool Sees(int client)
{
	float eyes[3], at[3];
	GetClientEyePosition(client, eyes);
	GetClientEyePosition(g_iCivilian, at);
	TR_TraceRayFilter(eyes, at, MASK_VISIBLE, RayType_EndPoint, OnlyWorld);
	return !TR_DidHit();
}

public bool OnlyWorld(int entity, int mask)
{
	return entity == 0 || entity > MaxClients;
}

bool ByPoint(const float pos[3])
{
	float at[3];
	int point = -1;
	while ((point = FindEntityByClassname(point, "team_control_point")) != -1)
	{
		GetEntPropVector(point, Prop_Data, "m_vecAbsOrigin", at);
		if (GetVectorDistance(pos, at) < POINT)
		{
			return true;
		}
	}
	return false;
}

void Finish(float now)
{
	float steps = float(g_iSteps > 0 ? g_iSteps : 1);
	LogMessage("CB done: seconds %.0f, walked %.0f, teammates near %.1f, enemy sees it %.0f percent, hurt %d by %d bots, point RED %.0f BLU %.0f percent, %d frames, %d late, the slowest %.1f ms",
		now - g_fSince, g_fWalked, float(g_iNear) / steps, float(g_iSeen) * 100.0 / steps, g_iHurt, g_iHurtBy,
		float(g_iPoint[0]) * 100.0 / steps, float(g_iPoint[1]) * 100.0 / steps, g_iFrames, g_iLate, g_fWorst * 1000.0);
	g_iCivilian = 0;
}

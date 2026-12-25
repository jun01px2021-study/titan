// Notes how long bots live on a real TF2 server, for game/tests/x1000-health.sh (titantf/titan#1924). Never on a live
// server. One line per spawn and per death goes in the plugin log; x1000-health.py makes the table of them.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <tf2_stocks>

#define PEACE 10.0      // this long without a hit, and the next hit starts another fight
#define DEAD_RINGER 32  // death_flags of a death that a Dead Ringer only plays

float g_fSpawn[MAXPLAYERS + 1];
float g_fFirst[MAXPLAYERS + 1];  // first hit of this fight, 0 = none
float g_fLast[MAXPLAYERS + 1];   // last hit
int g_iHits[MAXPLAYERS + 1], g_iDamage[MAXPLAYERS + 1];
int g_iPlayed;                   // seconds of running round in this phase

public Plugin myinfo = { name = "x1000 health test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

public void OnPluginStart()
{
	HookEvent("player_spawn", Event_Spawn);
	HookEvent("player_hurt", Event_Hurt);
	HookEvent("player_death", Event_Death);
	RegServerCmd("xh_phase", Command_Phase);
	RegServerCmd("xh_done", Command_Done);
	CreateTimer(1.0, Timer_Second, _, TIMER_REPEAT);
	LogMessage("XH loaded");
}

/** Nobody may shoot back after a round is won, and nobody can shoot before it starts. */
bool Running()
{
	return GameRules_GetRoundState() == RoundState_RoundRunning;
}

/** Everybody starts the phase alive, with the health of the setting that was typed just before. */
public Action Command_Phase(int args)
{
	char name[32];
	GetCmdArg(1, name, sizeof(name));
	LogMessage("XH phase %s", name);
	g_iPlayed = 0;
	for(int client = 1; client <= MaxClients; client++)
	{
		if(IsClientInGame(client) && GetClientTeam(client) >= 2) TF2_RespawnPlayer(client);
	}
	return Plugin_Handled;
}

public Action Command_Done(int args)
{
	LogMessage("XH done seconds=%d", g_iPlayed);
	return Plugin_Handled;
}

public Action Timer_Second(Handle timer)
{
	if(Running()) g_iPlayed++;
	return Plugin_Continue;
}

public void Event_Spawn(Event event, const char[] name, bool dontBroadcast)
{
	int userid = event.GetInt("userid"), client = GetClientOfUserId(userid);
	if(!client || GetClientTeam(client) < 2) return;
	g_fSpawn[client] = GetGameTime();
	g_fFirst[client] = 0.0;
	CreateTimer(1.0, Timer_Spawned, userid); // the plugin fills the health up 0.1 seconds after the spawn
}

public Action Timer_Spawned(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if(!client || !IsClientInGame(client) || !IsPlayerAlive(client)) return Plugin_Stop;
	LogMessage("XH spawn class=%d max=%d health=%d hurt=%d", TF2_GetPlayerClass(client),
		GetEntProp(GetPlayerResourceEntity(), Prop_Send, "m_iMaxHealth", _, client), GetClientHealth(client), g_fFirst[client] > 0.0);
	return Plugin_Stop;
}

public void Event_Hurt(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid")), attacker = GetClientOfUserId(event.GetInt("attacker"));
	if(!client || !attacker || attacker == client) return;
	float now = GetGameTime();
	if(g_fFirst[client] == 0.0 || now - g_fLast[client] > PEACE)
	{
		g_fFirst[client] = now;
		g_iHits[client] = 0;
		g_iDamage[client] = 0;
	}
	if(!g_iHits[client] || now != g_fLast[client]) g_iHits[client]++; // the pellets of one shot are one hit
	g_iDamage[client] += event.GetInt("damageamount");
	g_fLast[client] = now;
}

public void Event_Death(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid")), attacker = GetClientOfUserId(event.GetInt("attacker"));
	if(!client || !attacker || attacker == client || event.GetInt("death_flags") & DEAD_RINGER || !Running()) return;
	char weapon[64];
	event.GetString("weapon", weapon, sizeof(weapon));
	float now = GetGameTime();
	LogMessage("XH death class=%d by=%d weapon=%s custom=%d hits=%d damage=%d fight=%.2f life=%.1f", TF2_GetPlayerClass(client),
		TF2_GetPlayerClass(attacker), weapon, event.GetInt("customkill"), g_iHits[client], g_iDamage[client],
		g_fFirst[client] > 0.0 ? now - g_fFirst[client] : 0.0, now - g_fSpawn[client]);
	g_fFirst[client] = 0.0;
}

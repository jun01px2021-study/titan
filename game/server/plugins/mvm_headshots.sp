// mvm_headshots: a player's bullet that hits a robot's head is a critical hit, with any hitscan weapon.
// The old titan MvM servers' plugin (myst, "Headshots" 1.0), ported to SourceMod 1.12 (titantf/titan#593);
// titan-chat's MvM tip promises it. Changed: only players' own bullets count (no robots, sentries or
// melee), and only on MvM maps. Built by setup.sh with TITAN_GAMEMODES=mvm.
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>
#include <titan/version>
#include <sdktools>
#include <sdkhooks>

#define HITGROUP_HEAD 1

public Plugin myinfo =
{
	name        = "Titan.TF - Headshots",
	author      = "myst",
	description = "Critical damage for hitscan headshots on MvM robots",
	version     = TITAN_VERSION,
	url         = "https://titan.tf"
};

public void OnPluginStart()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			OnClientPutInServer(client);
		}
	}
}

// Robots only: they are the bots on an MvM map.
public void OnClientPutInServer(int client)
{
	if (IsFakeClient(client))
	{
		SDKHook(client, SDKHook_TraceAttack, OnTraceAttack);
	}
}

public Action OnTraceAttack(int victim, int &attacker, int &inflictor, float &damage, int &damagetype, int &ammotype, int hitbox, int hitgroup)
{
	// A sentry's bullets have the sentry as inflictor and its builder as attacker.
	if (hitgroup != HITGROUP_HEAD || attacker < 1 || attacker > MaxClients || inflictor != attacker)
	{
		return Plugin_Continue;
	}
	if (!(damagetype & (DMG_BULLET | DMG_BUCKSHOT)) || damagetype & DMG_CRIT)
	{
		return Plugin_Continue;
	}
	if (IsFakeClient(attacker) || GetClientTeam(attacker) == GetClientTeam(victim) || !GameRules_GetProp("m_bPlayingMannVsMachine"))
	{
		return Plugin_Continue;
	}
	damagetype |= DMG_CRIT;
	return Plugin_Changed;
}

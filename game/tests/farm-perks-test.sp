// Test plugin of game/tests/farm-perks.sh (titantf/titan#1754): the bot "Farm Player" holds the attack button, and the
// time between two shots is what the game itself does, not what a plugin asked for. Never on a live server.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>

#define SETTLE 1.6 // seconds until a weapon is out, and a minigun spins

char g_sLabel[64];
int g_iSlot;
int g_iClip = -1;        // the full clip of the weapon in hand
bool g_bReload;
float g_flFrom;          // 0.0 = nothing to do
float g_flUntil;
int g_iShots;
float g_flFirst;
float g_flLast;

public void OnPluginStart()
{
	CreateConVar("titan_idle", "1", "The Idle server's setting, titan-server's own on a real one."); // achievement_strange reads it
	RegServerCmd("fp_class", Command_Class);   // class number
	RegServerCmd("fp_shoot", Command_Shoot);   // slot, seconds, label
	RegServerCmd("fp_reload", Command_Reload); // slot, label
	RegServerCmd("fp_say", Command_Say);       // a console command of the player
	RegServerCmd("fp_leave", Command_Leave);
}

public void OnMapStart()
{
	char map[64];
	GetCurrentMap(map, sizeof(map));
	g_flFrom = 0.0;
	LogMessage("FP loaded %s", map);
}

int Player()
{
	char name[MAX_NAME_LENGTH];
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && GetClientName(i, name, sizeof(name)) && StrContains(name, "Farm Player") != -1)
		{
			return i;
		}
	}
	LogMessage("FP no player");
	return 0;
}

public Action Command_Class(int args)
{
	int client = Player();
	if (client != 0)
	{
		TF2_SetPlayerClass(client, view_as<TFClassType>(GetCmdArgInt(1)), false, true);
		TF2_RespawnPlayer(client);
		TF2_RegeneratePlayer(client);
		SetEntProp(client, Prop_Data, "m_takedamage", 0); // its own rockets
	}
	return Plugin_Handled;
}

/** The weapon of `slot` in hand, full. False when there is none. */
bool Take(int client, int slot)
{
	int weapon = client != 0 && IsPlayerAlive(client) ? GetPlayerWeaponSlot(client, slot) : -1;
	if (weapon <= MaxClients)
	{
		LogMessage("FP no weapon in slot %d", slot);
		return false;
	}
	SetEntPropEnt(client, Prop_Send, "m_hActiveWeapon", weapon);
	g_iSlot = slot;
	g_iClip = GetEntProp(weapon, Prop_Send, "m_iClip1");
	g_iShots = 0;
	return true;
}

public Action Command_Shoot(int args)
{
	int client = Player();
	if (Take(client, GetCmdArgInt(1)))
	{
		GetCmdArg(3, g_sLabel, sizeof(g_sLabel));
		g_bReload = false;
		g_flFrom = GetGameTime() + SETTLE;
		g_flUntil = g_flFrom + GetCmdArgFloat(2);
	}
	return Plugin_Handled;
}

public Action Command_Reload(int args)
{
	int client = Player();
	if (Take(client, GetCmdArgInt(1)))
	{
		GetCmdArg(2, g_sLabel, sizeof(g_sLabel));
		g_bReload = true;
		g_flFrom = GetGameTime() + SETTLE;
		g_flUntil = g_flFrom + 12.0;
	}
	return Plugin_Handled;
}

public Action Command_Say(int args)
{
	char line[64];
	GetCmdArgString(line, sizeof(line));
	int client = Player();
	if (client != 0)
	{
		FakeClientCommand(client, "%s", line);
	}
	return Plugin_Handled;
}

public Action Command_Leave(int args)
{
	int client = Player();
	if (client != 0)
	{
		KickClient(client, "test");
	}
	return Plugin_Handled;
}

/** The game asks this once for each shot and swing. */
public Action TF2_CalcIsAttackCritical(int client, int weapon, char[] weaponname, bool &result)
{
	float now = GetGameTime();
	if (g_flFrom == 0.0 || g_bReload || now < g_flFrom || client != Player() || (g_iShots > 0 && now - g_flLast < 0.001))
	{
		return Plugin_Continue;
	}
	g_flFirst = g_iShots == 0 ? now : g_flFirst;
	g_flLast = now;
	g_iShots++;
	return Plugin_Continue;
}

public Action OnPlayerRunCmd(int client, int &buttons, int &impulse, float vel[3], float angles[3], int &weapon)
{
	// Bots stand still and do nothing of their own.
	buttons = 0;
	impulse = 0;
	weapon = 0;
	vel[0] = vel[1] = vel[2] = 0.0;
	if (g_flFrom == 0.0 || !IsPlayerAlive(client) || client != Player())
	{
		return Plugin_Changed;
	}
	angles[0] = -80.0;
	TeleportEntity(client, NULL_VECTOR, angles, NULL_VECTOR); // a bot shoots where its own head looks
	int held = GetPlayerWeaponSlot(client, g_iSlot);
	if (held <= MaxClients)
	{
		return Plugin_Changed;
	}
	SetEntPropEnt(client, Prop_Send, "m_hActiveWeapon", held);
	int type = GetEntProp(held, Prop_Send, "m_iPrimaryAmmoType");
	if (type > 0)
	{
		SetEntProp(client, Prop_Send, "m_iAmmo", 100, _, type);
	}
	if (g_bReload)
	{
		buttons = Reload(held);
	}
	else
	{
		buttons = IN_ATTACK;
		if (g_iClip > 0)
		{
			SetEntProp(held, Prop_Send, "m_iClip1", g_iClip); // shots only, no reload
		}
		if (GetGameTime() >= g_flUntil)
		{
			LogMessage("FP shots %s: %d shots, %.4f s apart", g_sLabel, g_iShots, g_iShots > 1 ? (g_flLast - g_flFirst) / float(g_iShots - 1) : 0.0);
			g_flFrom = 0.0;
		}
	}
	return Plugin_Changed;
}

/** An empty weapon until it is full again. */
int Reload(int weapon)
{
	float now = GetGameTime();
	if (now < g_flFrom)
	{
		return 0;
	}
	if (g_iShots == 0)
	{
		g_iShots = 1;
		g_flFirst = now;
		SetEntProp(weapon, Prop_Send, "m_iClip1", 0);
		return IN_RELOAD;
	}
	if (GetEntProp(weapon, Prop_Send, "m_iClip1") >= g_iClip || now >= g_flUntil)
	{
		LogMessage("FP reload %s: %d in %.4f s", g_sLabel, GetEntProp(weapon, Prop_Send, "m_iClip1"), now - g_flFirst);
		g_flFrom = 0.0;
		return 0;
	}
	return IN_RELOAD;
}

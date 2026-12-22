// vshbots_move: walks the bots of a VS Saxton Hale / Freak Fortress round. An invisible BLU flag follows
// the boss and a RED one sits on the RED player nearest to it, so TFBots go for the other team's flag:
// RED bots chase the boss, a bot boss chases the players. Needs vshbots_logic (the archive's plugin).
// The old titan plugin (myst, "Titan.TF - VSH/FF2 Bots: Movement", 1.0, after tRololo312312's VSH bots,
// AlliedModders 2298623), ported to the SourceMod 1.12 compiler with one fix (titantf/titan#626): it
// looked vshbots_logic up by the file name "vshbots_logic.smx", which never matches a plugin loaded from
// plugins/disabled/freakfortress or plugins/disabled/deathrun, so it always stopped itself on load.
// setup-addons.sh builds it into both folders.
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>
#include <titan/version>
#include <sdktools>
#include <sdkhooks>

#define LOGIC "vshbots_logic.smx"

public Plugin myinfo =
{
	name        = "Titan.TF - VSH/FF2 Bots: Movement",
	author      = "myst",
	description = "",
	version     = TITAN_VERSION,
	url         = ""
};

public void OnAllPluginsLoaded()
{
	if (!LogicRunning())
	{
		SetFailState("logic plugin for these bots is not loaded!");
	}
}

// vshbots_logic.smx in any folder of plugins/: the file name is relative to plugins/.
bool LogicRunning()
{
	char file[PLATFORM_MAX_PATH];
	int len = strlen(LOGIC);
	bool found = false;
	Handle iter = GetPluginIterator();
	while (!found && MorePlugins(iter))
	{
		Handle plugin = ReadPlugin(iter);
		GetPluginFilename(plugin, file, sizeof(file));
		int at = strlen(file) - len;
		found = at >= 0 && StrEqual(file[at], LOGIC, false)
			&& (at == 0 || file[at - 1] == '/' || file[at - 1] == '\\')
			&& GetPluginStatus(plugin) == Plugin_Running;
	}
	delete iter;
	return found;
}

public void OnPluginStart()
{
	HookEvent("arena_round_start", RoundStarted);
}

public void OnMapStart()
{
	CreateTimer(0.1, MoveTimer, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

public Action OnFlagTouch(int point, int client)
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i))
		{
			return Plugin_Handled;
		}
	}
	return Plugin_Continue;
}

public void RoundStarted(Event event, const char[] name, bool dontBroadcast)
{
	CreateTimer(1.0, SpawnBlueFlag);
	CreateTimer(1.0, SpawnRedFlag);
	CreateTimer(2.0, FindFlag);
}

void SpawnFlag(int team)
{
	int flag = CreateEntityByName("item_teamflag");
	if (IsValidEntity(flag))
	{
		DispatchKeyValue(flag, "trail_effect", "0");
		DispatchKeyValue(flag, "ReturnTime", "1");
		DispatchKeyValue(flag, "flag_model", "models/empty.mdl");
		DispatchSpawn(flag);
		SetEntProp(flag, Prop_Send, "m_iTeamNum", team);
	}
}

public Action SpawnBlueFlag(Handle timer)
{
	SpawnFlag(3);
	return Plugin_Stop;
}

public Action SpawnRedFlag(Handle timer)
{
	SpawnFlag(2);
	return Plugin_Stop;
}

public Action FindFlag(Handle timer)
{
	int ent = -1;
	while ((ent = FindEntityByClassname(ent, "item_teamflag")) != INVALID_ENT_REFERENCE)
	{
		SDKHook(ent, SDKHook_StartTouch, OnFlagTouch);
		SDKHook(ent, SDKHook_Touch, OnFlagTouch);
	}
	return Plugin_Stop;
}

// Moves every flag of one team to pos.
void MoveFlags(int team, const float pos[3])
{
	int ent = -1;
	while ((ent = FindEntityByClassname(ent, "item_teamflag")) != INVALID_ENT_REFERENCE)
	{
		if (GetEntProp(ent, Prop_Send, "m_iTeamNum") == team)
		{
			TeleportEntity(ent, pos, NULL_VECTOR, NULL_VECTOR);
		}
	}
}

public Action MoveTimer(Handle timer)
{
	float origin[3], closest[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsPlayerAlive(client) || GetClientTeam(client) != 3)
		{
			continue;
		}
		GetClientAbsOrigin(client, origin);
		MoveFlags(3, origin);
		int target = ClosestEnemy(origin, client);
		if (target != -1)
		{
			GetClientAbsOrigin(target, closest);
			MoveFlags(2, closest);
		}
	}
	return Plugin_Continue;
}

// The nearest living player of another team, or -1.
int ClosestEnemy(const float center[3], int client)
{
	float pos[3];
	float distance = -1.0;
	int closest = -1;
	int team = GetClientTeam(client);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i == client || !IsClientInGame(i) || !IsPlayerAlive(i) || GetClientTeam(i) == team)
		{
			continue;
		}
		GetClientAbsOrigin(i, pos);
		float d = GetVectorDistance(center, pos);
		if (distance == -1.0 || d < distance)
		{
			distance = d;
			closest = i;
		}
	}
	return closest;
}

// A test-only plugin for game/tests/szf/szf-maps.sh (titantf/titan#1927): it fills a Super Zombie Fortress map with fake
// players and prints what happens. It is never on a live server. Every line it prints starts with "SZFP ".
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>
#include <sdktools>
#include <tf2_stocks>

int g_want;

public Plugin myinfo = {
	name = "szf-probe",
	author = "Titan",
	description = "Reports what a Super Zombie Fortress map does",
	version = "1.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	RegServerCmd("szf_probe_bots", Command_Bots);
	RegServerCmd("szf_probe", Command_Probe);
	HookEvent("teamplay_round_start", Event_Print);
	HookEvent("teamplay_setup_finished", Event_Print);
	HookEvent("teamplay_point_captured", Event_Print);
	HookEvent("teamplay_round_win", Event_Win);
}

public void OnMapStart()
{
	g_want = 0;
	CreateTimer(1.0, Timer_Fill, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

public void OnConfigsExecuted()
{
	char map[PLATFORM_MAX_PATH], display[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	GetMapDisplayName(map, display, sizeof(display));
	PrintToServer("SZFP MAP %s DISPLAY %s", map, display);
}

public void Event_Print(Event event, const char[] name, bool dontBroadcast)
{
	PrintToServer("SZFP EVENT %s", name);
}

public void Event_Win(Event event, const char[] name, bool dontBroadcast)
{
	PrintToServer("SZFP EVENT %s team %d reason %d", name, event.GetInt("team"), event.GetInt("winreason"));
}

Action Command_Bots(int args)
{
	g_want = GetCmdArgInt(1);
	return Plugin_Handled;
}

// One fake player a second. A player without a team or a class gets one, the rest is up to the game mode.
Action Timer_Fill(Handle timer)
{
	int count, red, blue;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i) || !IsFakeClient(i) || IsClientSourceTV(i))
		{
			continue;
		}
		count++;
		int team = GetClientTeam(i);
		if (team < 2)
		{
			team = blue * 3 < red ? 3 : 2; // about three survivors for each infected
			ChangeClientTeam(i, team);
		}
		if (TF2_GetPlayerClass(i) == TFClass_Unknown)
		{
			TF2_SetPlayerClass(i, team == 3 ? TFClass_Scout : TFClass_Soldier);
			TF2_RespawnPlayer(i);
		}
		if (team == 3)
		{
			blue++;
		}
		else
		{
			red++;
		}
	}
	if (count < g_want)
	{
		char name[16];
		FormatEx(name, sizeof(name), "Probe%d", count + 1);
		CreateFakeClient(name);
	}
	return Plugin_Continue;
}

Action Command_Probe(int args)
{
	int players[4], alive[4];
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i))
		{
			continue;
		}
		int team = GetClientTeam(i);
		if (team < 0 || team > 3)
		{
			continue;
		}
		players[team]++;
		if (IsPlayerAlive(i))
		{
			alive[team]++;
		}
	}
	// The plugin sets this cvar to 201 while it runs a round, so it tells a loaded plugin from one that is switched on.
	char state[16];
	PluginState(state, sizeof(state));
	ConVar metal = FindConVar("tf_sentrygun_metal_per_shell");
	PrintToServer("SZFP STATE plugin %s on %d round %d setup %d red %d/%d blue %d/%d points %d spawns %d",
		state, metal != null && metal.IntValue == 201 ? 1 : 0, view_as<int>(GameRules_GetRoundState()),
		GameRules_GetProp("m_bInSetup"), alive[2], players[2], alive[3], players[3],
		Count("team_control_point"), Count("info_player_teamspawn"));
	return Plugin_Handled;
}

int Count(const char[] classname)
{
	int n, entity = -1;
	while ((entity = FindEntityByClassname(entity, classname)) != -1)
	{
		n++;
	}
	return n;
}

void PluginState(char[] state, int size)
{
	char file[PLATFORM_MAX_PATH];
	strcopy(state, size, "missing");
	Handle iterator = GetPluginIterator();
	while (MorePlugins(iterator))
	{
		Handle plugin = ReadPlugin(iterator);
		GetPluginFilename(plugin, file, sizeof(file));
		if (StrContains(file, "superzombiefortress.smx", false) != -1)
		{
			strcopy(state, size, GetPluginStatus(plugin) == Plugin_Running ? "running" : "stopped");
		}
	}
	delete iterator;
}

// The people of game/tests/newyear-show.sh (titantf/titan#1684): bots that the copies of the plugins built for that test
// take for players. Never on a live server.
//
//   nys_join <1-9> <red | spec>   "Person <n>" comes in and joins that team
//
// Lines: "NYS loaded <map>", "NYS Person <n> is in", "NYS law <name> <code> +<n>" (what titan-law told every plugin).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <tf2>
#include <tf2_stocks>

public Plugin myinfo =
{
	name = "Titan test: the New Year show contract",
	author = "Titan",
	description = "Brings in bots as players",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	RegServerCmd("nys_join", Command_Join);
}

public void OnMapStart()
{
	char map[64];
	GetCurrentMap(map, sizeof(map));
	LogMessage("NYS loaded %s", map);
}

Action Command_Join(int args)
{
	char team[8], name[MAX_NAME_LENGTH];
	GetCmdArg(2, team, sizeof(team));
	FormatEx(name, sizeof(name), "Person %d", GetCmdArgInt(1));
	int bot = CreateFakeClient(name);
	if (bot < 1)
	{
		LogMessage("NYS %s did not come in", name);
		return Plugin_Handled;
	}
	DataPack pack = new DataPack();
	pack.WriteCell(GetClientUserId(bot));
	pack.WriteCell(StrEqual(team, "spec"));
	CreateTimer(1.0, Timer_Join, pack, TIMER_DATA_HNDL_CLOSE);
	return Plugin_Handled;
}

Action Timer_Join(Handle timer, DataPack pack)
{
	pack.Reset();
	int bot = GetClientOfUserId(pack.ReadCell());
	bool spectates = pack.ReadCell();
	if (bot < 1 || !IsClientInGame(bot))
	{
		LogMessage("NYS a bot left before it joined a team");
		return Plugin_Stop;
	}
	if (spectates)
	{
		ChangeClientTeam(bot, view_as<int>(TFTeam_Spectator));
	}
	else
	{
		ChangeClientTeam(bot, view_as<int>(TFTeam_Red));
		TF2_SetPlayerClass(bot, TFClass_Soldier);
		TF2_RespawnPlayer(bot);
	}
	LogMessage("NYS %N is in", bot);
	return Plugin_Stop;
}

/** titan-law tells every plugin of a player's progress (include/titan/law.inc). */
public void Titan_OnLaw(int client, const char[] code, int amount, int client2, int extra)
{
	if (StrEqual(code, "newyear_show"))
	{
		LogMessage("NYS law %N %s +%d", client, code, amount);
	}
}

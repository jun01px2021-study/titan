// Runs titan-legends/neutral-board.sp itself on a bot of a real TF2 server, for
// game/tests/neutral-board.sh (titantf/titan#1745). Never on a live server. The
// rest of titan-legends is not here: `board_out` makes the bot TitanRobot0 a
// neutral one, and it changes sides as neutral-fight.sp does it.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <dhooks>

bool g_bRobotServer;
bool g_bOut;
int g_iSwitches, g_iChecks, g_iWrong, g_iThinks, g_iThinkWrong;

bool NeutralLog_IsLegendBot(int client)
{
	char name[MAX_NAME_LENGTH];
	return client >= 1 && client <= MaxClients && IsClientInGame(client) && IsFakeClient(client)
		&& GetClientName(client, name, sizeof(name)) && StrContains(name, "TitanRobot") != -1;
}

bool Neutral_IsNeutral(int client) { return g_bOut && NeutralLog_IsLegendBot(client) && IsPlayerAlive(client); }

#include "titan-legends/neutral-board.sp"

public Plugin myinfo = { name = "neutral board test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

public void OnPluginStart()
{
	NeutralBoard_Init();
	RegServerCmd("board_lists", Command_Lists);
	RegServerCmd("board_out", Command_Out);
	RegServerCmd("board_kill", Command_Kill);
	LogMessage("BOARD loaded");
}

public void OnPluginEnd() { NeutralBoard_PutBack(); }

public void OnMapStart()
{
	NeutralBoard_OnMapStart();
	SDKHook(GetPlayerResourceEntity(), SDKHook_Think, Board_InsideThink);
}

public void OnClientDisconnect(int client) { NeutralBoard_OnDisconnect(client); }

static int Board_Bot()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (NeutralLog_IsLegendBot(client))
		{
			return client;
		}
	}
	return 0;
}

/** Players whose team number is `team`, with or without the neutral bot. */
static int Board_Players(int team, bool neutral)
{
	int count = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && GetClientTeam(client) == team && (neutral || !NeutralLog_IsLegendBot(client)))
		{
			count++;
		}
	}
	return count;
}

/** Where the sentries think too: every list has all its players, the neutral bot as well. */
public Action Board_InsideThink(int entity)
{
	g_iThinks++;
	if (GetTeamClientCount(2) != Board_Players(2, true) || GetTeamClientCount(3) != Board_Players(3, true))
	{
		g_iThinkWrong++;
	}
	return Plugin_Continue;
}

/** Outside the game's thinking, as the clients get it: no list has the neutral bot. */
public Action Command_Lists(int args)
{
	char what[32];
	GetCmdArg(1, what, sizeof(what));
	RequestFrame(Board_Lists);
	LogMessage("BOARD asked %s", what);
	return Plugin_Handled;
}

public void Board_Lists(any data)
{
	int bot = Board_Bot();
	LogMessage("BOARD lists %s RED %d of %d, BLU %d of %d, bot %s",
		GetTeamClientCount(2) == Board_Players(2, false) && GetTeamClientCount(3) == Board_Players(3, false) ? "ok" : "WRONG",
		GetTeamClientCount(2), Board_Players(2, false), GetTeamClientCount(3), Board_Players(3, false), bot != 0 ? "in" : "gone");
}

/** Out, then 40 changes of side with a look at everything after each. */
public Action Command_Out(int args)
{
	int bot = Board_Bot();
	if (g_bOut || bot == 0 || !IsPlayerAlive(bot))
	{
		LogMessage("BOARD %s", g_bOut ? "it is out" : "no living bot");
		return Plugin_Handled;
	}
	g_bOut = true;
	SetEntProp(bot, Prop_Data, "m_takedamage", 0); // the other bots do not kill it before the test ends
	g_iSwitches = g_iChecks = g_iWrong = g_iThinks = g_iThinkWrong = 0;
	CreateTimer(0.5, Timer_Switch, GetClientUserId(bot), TIMER_REPEAT);
	return Plugin_Handled;
}

public Action Timer_Switch(Handle timer, int userid)
{
	int bot = GetClientOfUserId(userid);
	if (bot == 0)
	{
		LogMessage("BOARD the bot left too soon");
		return Plugin_Stop;
	}
	g_iChecks++;
	int shown = GetEntProp(GetPlayerResourceEntity(), Prop_Send, "m_iTeam", _, bot);
	if (shown != 0 || GetTeamClientCount(2) != Board_Players(2, false) || GetTeamClientCount(3) != Board_Players(3, false))
	{
		g_iWrong++;
	}
	if (g_iSwitches == 40)
	{
		LogMessage("BOARD switches %d, checks %d, wrong %d, inside the game's thinking %d, wrong %d, alive %d", g_iSwitches, g_iChecks, g_iWrong,
			g_iThinks, g_iThinkWrong, IsPlayerAlive(bot));
		return Plugin_Stop;
	}
	g_iSwitches++;
	int life = GetEntProp(bot, Prop_Send, "m_lifeState");
	SetEntProp(bot, Prop_Send, "m_lifeState", 2);
	ChangeClientTeam(bot, 5 - GetClientTeam(bot));
	SetEntProp(bot, Prop_Send, "m_lifeState", life);
	return Plugin_Continue;
}

/** Dies, stays a second and is kicked, as in play. */
public Action Command_Kill(int args)
{
	int bot = Board_Bot();
	if (bot != 0)
	{
		ForcePlayerSuicide(bot);
		CreateTimer(1.0, Timer_Kick, GetClientUserId(bot));
	}
	return Plugin_Handled;
}

public Action Timer_Kick(Handle timer, int userid)
{
	int bot = GetClientOfUserId(userid);
	if (bot != 0)
	{
		KickClient(bot, "%s", "The robot left");
	}
	g_bOut = false;
	return Plugin_Stop;
}

// titan-maps: how long every human really played the running round, per team
// (`maps.round.end` played[]), for the win runs of titantf/titan#213. Counted
// every few seconds while they are on RED or BLU, not AFK, and not played for
// by the server. Who leaves is kept until the round ends: leaving must not
// save anybody from a loss. The website decides what a round is worth.

#define ROUNDTIME_TICK    5
/** Shorter than this is not sent. */
#define ROUNDTIME_MIN     30
/** MAP_ROUND_PLAYERS_MAX of the contract. */
#define ROUNDTIME_ROWS    64

enum struct RoundTime
{
	char steamId[24];
	int red;
	int blu;
}

int g_iRoundRed[MAXPLAYERS + 1];
int g_iRoundBlu[MAXPLAYERS + 1];
/** RoundTime of everybody who left during the round, once each. */
ArrayList g_hRoundLeft;

void RoundTime_Init()
{
	g_hRoundLeft = new ArrayList(sizeof(RoundTime));
	CreateTimer(float(ROUNDTIME_TICK), Timer_RoundTime, _, TIMER_REPEAT);
}

void RoundTime_Reset()
{
	g_hRoundLeft.Clear();
	for (int client = 1; client <= MaxClients; client++)
	{
		RoundTime_ResetClient(client);
	}
}

void RoundTime_ResetClient(int client)
{
	g_iRoundRed[client] = 0;
	g_iRoundBlu[client] = 0;
}

static bool RoundTime_IsPlaying(int client)
{
	return Maps_Earns(client) && !TitanAfk_Is(client) && Maps_IsPlayingTeam(GetClientTeam(client));
}

public Action Timer_RoundTime(Handle timer)
{
	if (!g_bRoundActive)
	{
		return Plugin_Continue;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!RoundTime_IsPlaying(client))
		{
			continue;
		}
		if (GetClientTeam(client) == MAPS_TEAM_RED)
		{
			g_iRoundRed[client] += ROUNDTIME_TICK;
		}
		else
		{
			g_iRoundBlu[client] += ROUNDTIME_TICK;
		}
	}
	return Plugin_Continue;
}

/** titan-api still knows their SteamID64 here. */
void RoundTime_OnLeave(int client)
{
	RoundTime time;
	if (g_bRoundActive && g_iRoundRed[client] + g_iRoundBlu[client] > 0
		&& TitanAPI_GetSteamId64(client, time.steamId, sizeof(time.steamId)))
	{
		RoundTime_TakeLeft(time);
		time.red += g_iRoundRed[client];
		time.blu += g_iRoundBlu[client];
		g_hRoundLeft.PushArray(time);
	}
	RoundTime_ResetClient(client);
}

/** What this SteamID64 played before it left, taken out of the list. */
static void RoundTime_TakeLeft(RoundTime time)
{
	int index = g_hRoundLeft.FindString(time.steamId);
	if (index != -1)
	{
		g_hRoundLeft.GetArray(index, time);
		g_hRoundLeft.Erase(index);
	}
}

/** One row per human: the team they played longest on, and if they were still there. Empties the list. */
JSONArray RoundTime_Rows()
{
	JSONArray rows = new JSONArray();
	RoundTime time;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Maps_IsTracked(client) || !TitanAPI_GetSteamId64(client, time.steamId, sizeof(time.steamId)))
		{
			continue;
		}
		time.red = 0;
		time.blu = 0;
		RoundTime_TakeLeft(time);
		time.red += g_iRoundRed[client];
		time.blu += g_iRoundBlu[client];
		RoundTime_Push(rows, time, RoundTime_IsPlaying(client) ? GetClientTeam(client) : 0);
	}
	for (int i = 0; i < g_hRoundLeft.Length; i++)
	{
		g_hRoundLeft.GetArray(i, time);
		RoundTime_Push(rows, time, 0);
	}
	RoundTime_Reset();
	return rows;
}

/** `now`: the team they are on at the end of the round, 0 for gone or away. */
static void RoundTime_Push(JSONArray rows, const RoundTime time, int now)
{
	int team = time.blu > time.red ? MAPS_TEAM_BLU : MAPS_TEAM_RED;
	int seconds = team == MAPS_TEAM_BLU ? time.blu : time.red;
	if (seconds < ROUNDTIME_MIN || rows.Length >= ROUNDTIME_ROWS)
	{
		return;
	}
	JSONObject row = Payload_RoundPlayed(time.steamId, team, seconds, now != team);
	rows.Push(row);
	delete row;
}

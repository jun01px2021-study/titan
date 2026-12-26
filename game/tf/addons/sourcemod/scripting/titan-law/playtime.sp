// `play_time`: one point for every full minute a human is on RED or BLU, AFK
// or not (#799). A second counts when it is seen, so map loads, a stalled
// server, time out of the round (spectators, who waits in Slender Fortress,
// #1747) and time the server plays for an AFK player (#1417) add nothing; they pause the minute, they do not reset it.
//
// The seconds belong to the userid in the slot, not to the connection: every
// map change disconnects and reconnects each client with the same userid, so
// the part minute carries over (#726). A new player in the slot has another
// userid and starts at 0.
//
// `play_active` (#2089) is the same minute without the seconds a player is AFK
// (titan/afk): the First steps of a new player ask for it.

#define PLAYTIME_POINT_SECONDS 60

static int s_iActiveSeconds[MAXPLAYERS + 1];
static int s_iActiveUserId[MAXPLAYERS + 1];

void Playtime_Init()
{
	CreateTimer(1.0, Playtime_Tick, _, TIMER_REPEAT);
}

/**
 * One counted second for `userid` in a slot whose seconds belong to `owner`.
 * Returns true when it completes a minute (the seconds start again at 0).
 */
bool Playtime_Step(int userid, int &owner, int &seconds)
{
	if (owner != userid)
	{
		owner = userid;
		seconds = 0;
	}
	if (++seconds < PLAYTIME_POINT_SECONDS)
	{
		return false;
	}
	seconds = 0;
	return true;
}

public Action Playtime_Tick(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client) || GetClientTeam(client) < view_as<int>(TFTeam_Red) || TitanAutoplay_Is(client)
			|| Round_Side(client) == LawSide_Out)
		{
			continue;
		}
		if (Playtime_Step(GetClientUserId(client), g_iPlayedUserId[client], g_iPlayedSeconds[client]))
		{
			Law_Fire(client, 0, LAW_PLAY_TIME);
		}
		if (!TitanAfk_Is(client)
			&& Playtime_Step(GetClientUserId(client), s_iActiveUserId[client], s_iActiveSeconds[client]))
		{
			Law_Fire(client, 0, LAW_PLAY_ACTIVE);
		}
	}
	return Plugin_Continue;
}

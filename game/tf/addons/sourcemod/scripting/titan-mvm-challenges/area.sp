// Goals that ask for several players: "every RED player" and `activators`.
//
// The finish of such a map is reached by one player and the map goes on for some
// seconds. With an `area`, that first goal only opens it: every RED player who is
// in the box until the map changes counts, also one who came earlier or was
// brought there by the map. The list is looked at again all the time, because a
// player who leaves or goes AFK can be the one the team still waited for.

#define AREA_TICK 0.5
#define AREA_SIDE 24.0     // half of a player's width
#define AREA_TALL 82.0     // a player's height

void Area_OnConfigLoaded()
{
	Challenge c;
	for (int i = 0; i < g_Challenges.Length; i++)
	{
		g_Challenges.GetArray(i, c);
		if (c.everyone || c.activators > 0)
		{
			CreateTimer(AREA_TICK, Area_Tick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
			return;
		}
	}
}

Action Area_Tick(Handle timer)
{
	if (!g_bLoaded)
	{
		return Plugin_Stop;
	}
	Area_Check();
	return Plugin_Continue;
}

void Area_Check()
{
	Challenge c;
	for (int i = 0; i < g_Challenges.Length; i++)
	{
		g_Challenges.GetArray(i, c);
		if (c.done || !c.armed || c.failed || !c.watching)
		{
			continue;
		}
		if (c.hasArea)
		{
			Area_Collect(c);
		}
		c.progress = c.seen.Size;
		if (c.progress == 0)
		{
			continue;
		}
		Sig_Check(c);
		g_Challenges.SetArray(i, c);
		if (c.done)
		{
			Report_Complete(c);
		}
	}
}

/** Every living RED player who touches the box now has been there. */
void Area_Collect(Challenge c)
{
	float at[3];
	char key[16];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Mvmc_IsRedHuman(client) || !IsPlayerAlive(client))
		{
			continue;
		}
		GetClientAbsOrigin(client, at);
		if (at[0] < c.area[0] - AREA_SIDE || at[0] > c.area[3] + AREA_SIDE
			|| at[1] < c.area[1] - AREA_SIDE || at[1] > c.area[4] + AREA_SIDE
			|| at[2] < c.area[2] - AREA_TALL || at[2] > c.area[5])
		{
			continue;
		}
		IntToString(GetClientUserId(client), key, sizeof(key));
		c.seen.SetValue(key, true);
	}
}

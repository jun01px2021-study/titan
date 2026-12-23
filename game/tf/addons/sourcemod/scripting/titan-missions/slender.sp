// Goal contracts in Slender Fortress (#1732): only the players in the round
// play one. RED there is the round, BLU is everyone who waits or was caught, so
// BLU, ghosts and proxies make no progress, are not counted for the goal and
// can't win. Who helped and was caught later keeps the reward.

/** Seconds between two "ignored" log lines of one player. */
#define SLENDER_LOG_GAP 30.0

/** Made progress in the goal contract that runs now. */
bool g_bHelped[MAXPLAYERS + 1];

static float s_flIgnored[MAXPLAYERS + 1];

/** Counts for a goal contract: everyone outside Slender, the players in the round there. */
bool SlenderGoal_Counts(int client)
{
	return !QL_IsSlender() || TitanSlender_InRound(client);
}

/** Server log of what counted and what did not, in Slender only. */
void SlenderGoal_Log(int client, const char[] goal, int amount, bool counts)
{
	if (!QL_IsSlender())
	{
		return;
	}
	if (counts)
	{
		LogMessage("Goal contract in Slender: +%d for \"%s\" by a player in the round.", amount, goal);
		return;
	}
	if (GetGameTime() < s_flIgnored[client])
	{
		return;
	}
	s_flIgnored[client] = GetGameTime() + SLENDER_LOG_GAP;
	LogMessage("Goal contract in Slender: \"%s\" by a player who is not in the round (team %d) ignored.", goal, GetClientTeam(client));
}

void SlenderGoal_Forget(int client)
{
	g_bHelped[client] = false;
	s_flIgnored[client] = 0.0;
}

void SlenderGoal_Reset()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		SlenderGoal_Forget(client);
	}
}

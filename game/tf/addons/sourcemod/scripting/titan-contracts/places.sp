// titan-contracts: the places a player has for contracts (#1858). A contract
// that is still running takes one; a finished one frees it at once, also before
// it is turned in. The numbers are settings of the API (`contracts.places`), and
// the API has the last word when a contract is taken.

/** Places of the player. An API that sends none gives one. */
int Places_Count(int client)
{
	int places = 0;
	if (g_bApi)
	{
		TitanAPI_GetInt(client, "contracts.places", places);
	}
	return places > 0 ? places : 1;
}

/** Whether contract `n` still takes a place. */
static bool Places_Takes(int client, int n)
{
	return g_Contract[client][n].active && g_Contract[client][n].status == CONTRACT_STATUS_ACTIVE
		&& !g_Contract[client][n].completing;
}

int Places_Taken(int client)
{
	int taken = 0;
	for (int n = 0; n < g_iHeld[client]; n++)
	{
		if (Places_Takes(client, n))
		{
			taken++;
		}
	}
	return taken;
}

/**
 * True when nothing more can be taken; `why` then says so and names the contract
 * that is closest to done, as the website does.
 */
bool Places_Full(int client, char[] why, int maxlen)
{
	why[0] = '\0';
	int places = Places_Count(client);
	if (Places_Taken(client) < places)
	{
		return false;
	}
	int closest = -1;
	float most = -1.0;
	for (int n = 0; n < g_iHeld[client]; n++)
	{
		float done = Places_Takes(client, n) ? Format_FractionDone(client, n) : -1.0;
		if (done > most)
		{
			most = done;
			closest = n;
		}
	}
	if (places == 1)
	{
		FormatEx(why, maxlen, "You can hold one contract at a time. Finish or drop '%s' first.", g_Contract[client][closest].name);
	}
	else
	{
		FormatEx(why, maxlen, "All %d of your contract places are taken. Finish or drop one first: '%s' is closest to done.",
			places, g_Contract[client][closest].name);
	}
	return true;
}

/** The held contract of run `runId`, -1 when the player does not hold it (any more). */
int Places_Find(int client, const char[] runId)
{
	for (int n = 0; n < g_iHeld[client]; n++)
	{
		if (g_Contract[client][n].active && StrEqual(g_Contract[client][n].runId, runId))
		{
			return n;
		}
	}
	return -1;
}

/** Whether the player holds contract `contractId`, finished or not: the same one is held once. */
bool Places_Holds(int client, const char[] contractId)
{
	for (int n = 0; n < g_iHeld[client]; n++)
	{
		if (g_Contract[client][n].active && StrEqual(g_Contract[client][n].contractId, contractId))
		{
			return true;
		}
	}
	return false;
}

/** A run that was turned in or dropped: gone at once, before the new section is here. */
void Places_Close(int client, const char[] runId)
{
	int n = Places_Find(client, runId);
	if (n != -1)
	{
		g_Contract[client][n].active = false;
	}
}

/**
 * The held contracts in the order of the menu, as on the website: ready to turn
 * in first, then the one that runs out first. Returns how many there are.
 */
int Places_Order(int client, int order[CONTRACT_HELD_MAX])
{
	int count = 0;
	for (int n = 0; n < g_iHeld[client]; n++)
	{
		if (!g_Contract[client][n].active)
		{
			continue;
		}
		int at = count++;
		while (at > 0 && Places_Before(client, n, order[at - 1]))
		{
			order[at] = order[at - 1];
			at--;
		}
		order[at] = n;
	}
	return count;
}

static bool Places_Before(int client, int a, int b)
{
	bool readyA = g_Contract[client][a].status != CONTRACT_STATUS_ACTIVE;
	bool readyB = g_Contract[client][b].status != CONTRACT_STATUS_ACTIVE;
	if (readyA != readyB)
	{
		return readyA;
	}
	return g_Contract[client][a].deadline < g_Contract[client][b].deadline;
}

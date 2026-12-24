// titan-contracts: side panel block (legacy titan/panel.sp job stats block,
// setting `jobStats`), drawn by titan-hud (optional) through TitanHud_SetPanelLine.
// Only tracked contracts show, each at its place in the player's tracked list
// (#748, #1858), and none before that list is known. On an Auto panel (#1419) it is a
// shorter block, so that more fits next to it, and titan-hud puts the closest to
// complete first. In both modes a contract that cannot progress on this map
// stays tracked but off the panel, until a map where it can (#1419).

#define PANEL_OWNER "contracts"
#define PANEL_TEXT_ROOM 240      // bytes that fit one page of the side panel; a longer block gets a shorter objective
#define PANEL_LEAST_OBJECTIVE 16

void Panel_Refresh(int client)
{
	if (!g_bHud || !Contracts_IsHuman(client))
	{
		return;
	}
	// A changed place leaves the old line behind: clear first.
	TitanHud_ClearPanel(client, PANEL_OWNER);
	if (!g_bApi || !Contracts_Setting(client, "jobStats"))
	{
		return;
	}
	bool automatic = GetFeatureStatus(FeatureType_Native, "TitanHud_IsPanelAuto") == FeatureStatus_Available
		&& TitanHud_IsPanelAuto(client);
	for (int n = 0; n < g_iHeld[client]; n++)
	{
		if (!g_Contract[client][n].active)
		{
			continue;
		}
		int rank = TitanTracking_Rank(client, "contract", g_Contract[client][n].runId, -1);
		if (rank < 0 || !Panel_FitsMap(client, n))
		{
			continue;
		}
		if (automatic)
		{
			Panel_Offer(client, n, rank);
		}
		else
		{
			Panel_Show(client, n, rank);
		}
	}
}

/** The block of one tracked contract on a Manual panel, `rank` as in the tracked list. */
static void Panel_Show(int client, int n, int rank)
{
	char text[768];
	int limit = OBJECTIVE_MAX_BYTES;
	Panel_Text(client, n, limit, text, sizeof(text));
	while (strlen(text) > PANEL_TEXT_ROOM && limit > PANEL_LEAST_OBJECTIVE)
	{
		limit -= 8;
		Panel_Text(client, n, limit, text, sizeof(text));
	}
	TitanHud_SetPanelLine(client, PANEL_OWNER, TITAN_TRACK_ORDER(rank), text);
}

/** "Market Contract from Saxton Hale"; a side contract has no giver (#62). */
static void Panel_Kind(int client, int n, char[] out, int maxlen)
{
	Progress_Label(client, n, out, maxlen);
	if (!ConTracker_IsSide(client, n) && g_Contract[client][n].author[0] != '\0')
	{
		Format(out, maxlen, "%s from %s", out, g_Contract[client][n].author);
	}
}

/** The objective as its own block: an empty line above it, a line break below. Empty without one. */
static void Panel_Objective(int client, int n, int limit, char[] out, int maxlen)
{
	Format_Objective(client, n, out, maxlen, limit);
	if (out[0] != '\0')
	{
		Format(out, maxlen, " \n%s\n", out);
	}
}

/**
 * Name and giver, the objective as the website words it (#981), the time, the
 * progress: an empty line between them (#1588) and one at the end, so the
 * blocks below stand apart (#889).
 */
static void Panel_Text(int client, int n, int limit, char[] text, int maxlen)
{
	char stars[32], giver[100], objective[128];
	Panel_Kind(client, n, giver, sizeof(giver));
	Objective_Stars(g_Contract[client][n].level, stars, sizeof(stars));
	Panel_Objective(client, n, limit, objective, sizeof(objective));
	if (g_Contract[client][n].status == CONTRACT_STATUS_COMPLETE)
	{
		FormatEx(text, maxlen, "%s %s\n%s\n%s \n[ READY TO TURN IN ]\n \n", g_Contract[client][n].name, stars, giver, objective);
	}
	else if (g_Contract[client][n].status == CONTRACT_STATUS_TURNING_IN)
	{
		FormatEx(text, maxlen, "%s %s\n%s\n%s \n[ TURNING IN... ]\n \n", g_Contract[client][n].name, stars, giver, objective);
	}
	else
	{
		int left = Format_SecondsLeft(client, n);
		bool overdue = left <= 0;
		char time[32], expected[96], progress[160], bar[160];
		Objective_TimeToString(overdue ? -left : left, time, sizeof(time));
		Format_Expected(client, n, overdue, false, expected, sizeof(expected));
		Format_Progress(client, n, progress, sizeof(progress), bar, sizeof(bar));
		FormatEx(text, maxlen, "%s %s\n%s\n%s \n%s%s\n%s\n \n%s%s\n \n", g_Contract[client][n].name, stars, giver,
			objective, overdue ? "Overdue " : "", time, expected, progress, bar);
	}
}

/** Can a task of contract `n` that is not done yet progress in this mode and on this map? */
bool Panel_FitsMap(int client, int n)
{
	if (g_Contract[client][n].status != CONTRACT_STATUS_ACTIVE)
	{
		return true; // ready to turn in: a call to act anywhere
	}
	for (int i = 0; i < g_Contract[client][n].taskCount; i++)
	{
		if (g_Tasks[client][TASK(n, i)].local
			&& (g_Contract[client][n].scoreMode || Contracts_TaskCurrent(client, n, i) < g_Tasks[client][TASK(n, i)].goal))
		{
			return true;
		}
	}
	return false;
}

/** Offer the tracked contract to an Auto panel (#1419), `rank` as in the tracked list. */
static void Panel_Offer(int client, int n, int rank)
{
	char block[384], stars[32], kind[32], objective[128], state[224];
	Progress_Label(client, n, kind, sizeof(kind));
	Objective_Stars(g_Contract[client][n].level, stars, sizeof(stars));
	Panel_Objective(client, n, OBJECTIVE_MAX_BYTES, objective, sizeof(objective));
	int percent = 100;
	if (g_Contract[client][n].status == CONTRACT_STATUS_COMPLETE)
	{
		strcopy(state, sizeof(state), "[ READY TO TURN IN ]");
	}
	else if (g_Contract[client][n].status == CONTRACT_STATUS_TURNING_IN)
	{
		strcopy(state, sizeof(state), "[ TURNING IN... ]");
	}
	else
	{
		percent = RoundToFloor(Format_FractionDone(client, n) * 100.0);
		int left = Format_SecondsLeft(client, n);
		char time[32], progress[96], bar[64];
		Objective_TimeToString(left < 0 ? -left : left, time, sizeof(time));
		Format_Progress(client, n, progress, sizeof(progress), bar, sizeof(bar));
		FormatEx(state, sizeof(state), "%s(%s%s)", progress, left <= 0 ? "Overdue " : "", time);
	}
	FormatEx(block, sizeof(block), "%s %s\n%s\n%s \n%s\n \n", g_Contract[client][n].name, stars, kind, objective, state);
	TitanHud_OfferPanelLine(client, PANEL_OWNER, g_Contract[client][n].runId, rank, percent, true, block);
}

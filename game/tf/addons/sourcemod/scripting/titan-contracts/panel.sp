// titan-contracts: side panel block (legacy titan/panel.sp job stats block,
// setting `jobStats`), drawn by titan-hud (optional) through TitanHud_SetPanelLine.
// Only a tracked contract shows, at its place in the player's tracked list
// (#748). On an Auto panel (#1419) the contract is offered with or without
// tracking, as a shorter block so that more fits next to it. In both
// modes a contract that cannot progress on this map stays tracked but off the
// panel, until a map where it can (#1419).

#define PANEL_OWNER "contracts"

void Panel_Refresh(int client)
{
	if (!g_bHud || !Contracts_IsHuman(client))
	{
		return;
	}
	int rank = -1;
	if (g_Contract[client].active)
	{
		rank = g_bApi ? TitanTracking_Rank(client, "contract", g_Contract[client].runId) : 0;
	}
	bool automatic = GetFeatureStatus(FeatureType_Native, "TitanHud_IsPanelAuto") == FeatureStatus_Available
		&& TitanHud_IsPanelAuto(client);
	bool shown = g_Contract[client].active && Contracts_Setting(client, "jobStats") && Panel_FitsMap(client);
	if (automatic || rank < 0 || !shown)
	{
		TitanHud_ClearPanel(client, PANEL_OWNER);
		if (automatic && shown)
		{
			Panel_Offer(client, rank);
		}
		return;
	}
	char text[768], stars[32], objective[128];
	Objective_Stars(g_Contract[client].level, stars, sizeof(stars));
	// Name, giver and the objective as the website words it (#981); every
	// block ends in one blank line, so the blocks below it stand apart (#889).
	Format_Objective(client, objective, sizeof(objective));
	if (objective[0] != '\0')
	{
		StrCat(objective, sizeof(objective), "\n");
	}
	if (g_Contract[client].status == CONTRACT_STATUS_COMPLETE)
	{
		Format(text, sizeof(text), "%s %s\n%s\n%s \n[ READY TO TURN IN ]\n \n", g_Contract[client].name, stars, g_Contract[client].author, objective);
	}
	else if (g_Contract[client].status == CONTRACT_STATUS_TURNING_IN)
	{
		Format(text, sizeof(text), "%s %s\n%s\n%s \n[ TURNING IN... ]\n \n", g_Contract[client].name, stars, g_Contract[client].author, objective);
	}
	else
	{
		int left = Format_SecondsLeft(client);
		bool overdue = left <= 0;
		char time[32], expected[96], progress[160], bar[160];
		Objective_TimeToString(overdue ? -left : left, time, sizeof(time));
		Format_Expected(client, overdue, false, expected, sizeof(expected));
		Format_Progress(client, progress, sizeof(progress), bar, sizeof(bar));
		Format(text, sizeof(text), "%s %s\n%s\n%s \n%s%s\n%s\n \n%s%s\n \n", g_Contract[client].name, stars, g_Contract[client].author,
			objective, overdue ? "Overdue " : "", time, expected, progress, bar);
	}
	// A changed place leaves the old line behind: clear first.
	TitanHud_ClearPanel(client, PANEL_OWNER);
	TitanHud_SetPanelLine(client, PANEL_OWNER, TITAN_TRACK_ORDER(rank), text);
}

/** Can a task that is not done yet progress in this mode and on this map? */
bool Panel_FitsMap(int client)
{
	return Panel_CanProgress(client, 0);
}

/** The same with a class of `classBit`, 0 = any class. */
static bool Panel_CanProgress(int client, int classBit)
{
	if (g_Contract[client].status != CONTRACT_STATUS_ACTIVE)
	{
		return true; // ready to turn in: a call to act anywhere
	}
	for (int i = 0; i < g_Contract[client].taskCount; i++)
	{
		int classMask = g_Tasks[client][i].classMask;
		if (g_Tasks[client][i].local && (classMask == 0 || classBit == 0 || (classMask & classBit) != 0)
			&& (g_Contract[client].scoreMode || Contracts_TaskCurrent(client, i) < g_Tasks[client][i].goal))
		{
			return true;
		}
	}
	return false;
}

/** Offer the contract to an Auto panel (#1419), `rank` as in the tracked list (-1 = untracked). */
static void Panel_Offer(int client, int rank)
{
	if (rank < 0 && !Panel_CanProgress(client, 1 << view_as<int>(TF2_GetPlayerClass(client))))
	{
		return;
	}
	char block[384], stars[32], objective[128], state[224];
	Objective_Stars(g_Contract[client].level, stars, sizeof(stars));
	Format_Objective(client, objective, sizeof(objective));
	if (objective[0] != '\0')
	{
		StrCat(objective, sizeof(objective), "\n");
	}
	int percent = 100;
	if (g_Contract[client].status == CONTRACT_STATUS_COMPLETE)
	{
		strcopy(state, sizeof(state), "[ READY TO TURN IN ]");
	}
	else if (g_Contract[client].status == CONTRACT_STATUS_TURNING_IN)
	{
		strcopy(state, sizeof(state), "[ TURNING IN... ]");
	}
	else
	{
		percent = RoundToFloor(Format_FractionDone(client) * 100.0);
		int left = Format_SecondsLeft(client);
		char time[32], progress[96], bar[64];
		Objective_TimeToString(left < 0 ? -left : left, time, sizeof(time));
		Format_Progress(client, progress, sizeof(progress), bar, sizeof(bar));
		FormatEx(state, sizeof(state), "%s(%s%s)", progress, left <= 0 ? "Overdue " : "", time);
	}
	FormatEx(block, sizeof(block), "%s %s\n%s%s\n \n", g_Contract[client].name, stars, objective, state);
	TitanHud_OfferPanelLine(client, PANEL_OWNER, g_Contract[client].runId, rank, percent, true, block);
}

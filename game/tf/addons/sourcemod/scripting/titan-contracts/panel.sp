// titan-contracts: side panel block (legacy titan/panel.sp job stats block,
// setting `jobStats`), drawn by titan-hud (optional) through TitanHud_SetPanelLine.
// Only a tracked contract shows, at its place in the player's tracked list (#748).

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
	if (rank < 0 || !Contracts_Setting(client, "jobStats"))
	{
		TitanHud_ClearPanel(client, PANEL_OWNER);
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

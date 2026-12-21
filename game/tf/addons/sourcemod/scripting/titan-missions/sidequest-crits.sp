// titan-missions: the crit window side quest (#1089, Renown's second batch).
// Every living player of the quest team gets TF2's own boost for the window
// (titan_sidequests_crits_seconds, 30 s): the crit canteen glow on MvM, the
// Buff Banner's mini-crits on PvP (titan_sidequests_crits_cond), so everyone
// sees who has it. Kills of any enemy (robots too) by the team count. Players
// who respawn inside the window get it again. The boost is taken back at the
// window's end, on round end and on map change (SideQuestCrits_End). In a
// PvP race (#1274, sidequest-duel.sp) both teams get it and race to the kills.

static TFCond SideQuestCrits_Cond()
{
	return g_iSqCritCond == SQ_CRITS_FULL ? TFCond_CritCanteen : TFCond_Buffed;
}

/** Players on the enemy team (bots and robots too, not our own NPCs). */
static int SideQuestCrits_CountEnemies()
{
	int enemy = SideQuest_Enemy(g_iSqTeam);
	int count = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && !g_bSqBot[client] && GetClientTeam(client) == enemy)
		{
			count++;
		}
	}
	return count;
}

bool SideQuestCrits_Setup(char[] why, int maxlen)
{
	int enemies = SideQuestCrits_CountEnemies();
	if (enemies == 0)
	{
		strcopy(why, maxlen, "the enemy team is empty");
		return false;
	}
	g_iSqCritCond = SideQuest_CritsCond(g_cvSqCritsCond.IntValue, QL_IsMvM());
	int count = SideQuest_CritsKills(enemies);
	g_flSqGoal = float(count);
	FormatEx(g_sSqGoal, SQ_GOAL_LEN, "Kill %d %s inside the %s window", count, QL_IsMvM() ? "robots" : "enemies",
		g_iSqCritCond == SQ_CRITS_FULL ? "crit" : "mini-crit");
	return true;
}

/** The boost for every living player of the team (both teams in a race) that lacks it, until the window closes. */
void SideQuestCrits_Give()
{
	float left = g_flSqEndsAt - GetGameTime();
	if (left <= 0.0)
	{
		return;
	}
	TFCond cond = SideQuestCrits_Cond();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || g_bSqBot[client] || !IsPlayerAlive(client))
		{
			continue;
		}
		int team = GetClientTeam(client);
		if (team != g_iSqTeam && !(g_bSqRace && team == SideQuest_Enemy(g_iSqTeam)))
		{
			continue;
		}
		if (!TF2_IsPlayerInCondition(client, cond))
		{
			TF2_AddCondition(client, cond, left);
			g_bSqCritGiven[client] = true;
		}
	}
}

int SideQuestCrits_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	if (!timeUp)
	{
		SideQuestCrits_Give();
	}
	FormatEx(status, maxlen, "%s window: %d/%d kills", g_iSqCritCond == SQ_CRITS_FULL ? "Crit" : "Mini-crit",
		RoundToFloor(g_flSqProgress), RoundToFloor(g_flSqGoal));
	if (g_flSqProgress >= g_flSqGoal)
	{
		return 1;
	}
	if (timeUp)
	{
		strcopy(why, whyLen, "the crit window closed");
		return -1;
	}
	return 0;
}

/** Takes the boost back from everyone who got it from the window (any end). */
void SideQuestCrits_End()
{
	TFCond cond = SideQuestCrits_Cond();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!g_bSqCritGiven[client])
		{
			continue;
		}
		g_bSqCritGiven[client] = false;
		if (IsClientInGame(client) && TF2_IsPlayerInCondition(client, cond))
		{
			TF2_RemoveCondition(client, cond);
		}
	}
}

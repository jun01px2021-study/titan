// titan-missions: target elimination (#1588), from titan-minigames. One player
// a team is the target, with an outline through walls and a marker; the first
// team to kill the other team's target wins, and the killer and the assister
// are paid. A suicide or a fall changes nothing. A target who leaves the
// server or the team is replaced by a teammate; with nobody left it fails, as
// it does when the clock (titan_sidequests_target_seconds) runs out.

static int s_iSqTargetUserId[4];                      // by team (2 RED, 3 BLU)
static char s_sSqTargetName[4][MAX_NAME_LENGTH];

void SideQuestTarget_Reset()
{
	for (int team = 0; team < sizeof(s_iSqTargetUserId); team++)
	{
		s_iSqTargetUserId[team] = 0;
		s_sSqTargetName[team][0] = '\0';
	}
}

/** A random human of `team`, one who is alive first; 0 when the team has none. */
static int SideQuestTarget_Pick(int team)
{
	int alive[MAXPLAYERS + 1];
	int dead[MAXPLAYERS + 1];
	int aliveCount = 0;
	int deadCount = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client) || g_bSqBot[client] || GetClientTeam(client) != team)
		{
			continue;
		}
		if (IsPlayerAlive(client))
		{
			alive[aliveCount++] = client;
		}
		else
		{
			dead[deadCount++] = client;
		}
	}
	if (aliveCount > 0)
	{
		return alive[GetRandomInt(0, aliveCount - 1)];
	}
	return deadCount > 0 ? dead[GetRandomInt(0, deadCount - 1)] : 0;
}

/** Makes a player of `team` its target. False when nobody is left on it. */
static bool SideQuestTarget_Set(int team)
{
	int client = SideQuestTarget_Pick(team);
	if (client == 0)
	{
		return false;
	}
	s_iSqTargetUserId[team] = GetClientUserId(client);
	Titan_CleanClientName(client, s_sSqTargetName[team], sizeof(s_sSqTargetName[]));
	SideQuestKills_Glow(client, true);
	char enemy[8];
	char label[8];
	char color[16];
	char name[TITAN_CHAT_NAME_BYTES];
	SideQuest_TeamLabel(SideQuest_Enemy(team), enemy, sizeof(enemy));
	SideQuest_TeamLabel(team, label, sizeof(label));
	SideQuest_TeamColor(team, color, sizeof(color));
	QL_FormatName(client, name, sizeof(name));
	Titan_PrintNamed(0, "%s%s target\x01: %s\x01.", color, label, name);
	Titan_PrintPlain(client, "%sYou are the target\x01: %s wins if they kill you first.", QL_COLOR_MYTHIC, enemy);
	return true;
}

/** The target of `team`, 0 when they left the server or the team. */
static int SideQuestTarget_Get(int team)
{
	int client = GetClientOfUserId(s_iSqTargetUserId[team]);
	return client != 0 && QL_IsHuman(client) && GetClientTeam(client) == team ? client : 0;
}

bool SideQuestTarget_Setup(char[] why, int maxlen)
{
	SideQuestTarget_Reset();
	if (!SideQuestTarget_Set(SQ_TEAM_RED) || !SideQuestTarget_Set(SQ_TEAM_BLU))
	{
		strcopy(why, maxlen, "target elimination needs a player on both teams");
		return false;
	}
	strcopy(g_sSqGoal, SQ_GOAL_LEN, "Kill the enemy target before they kill yours");
	return true;
}

int SideQuestTarget_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	if (g_iSqKillsWinner != 0)
	{
		return SideQuestRace_Decide(g_iSqKillsWinner, why, whyLen);
	}
	for (int team = SQ_TEAM_RED; team <= SQ_TEAM_BLU; team++)
	{
		int client = SideQuestTarget_Get(team);
		if (client != 0)
		{
			if (IsPlayerAlive(client))
			{
				SideQuestKills_Glow(client, true); // a respawn can clear it
			}
			continue;
		}
		int gone = GetClientOfUserId(s_iSqTargetUserId[team]);
		if (gone != 0)
		{
			SideQuestKills_Glow(gone, false); // switched team: no longer the target
		}
		if (!SideQuestTarget_Set(team))
		{
			strcopy(why, whyLen, "a target left and nobody is there to take over");
			return -1;
		}
	}
	SideQuestTarget_Score(status, maxlen);
	if (timeUp)
	{
		strcopy(why, whyLen, "both targets lived");
		return -1;
	}
	return 0;
}

/** The other team killed a target: they win. A suicide or a fall does not count. */
void SideQuestTarget_OnDeath(int victim, int attacker, int assister)
{
	int hit = SideQuestKills_Team(victim);
	if (hit == 0 || GetClientUserId(victim) != s_iSqTargetUserId[hit] || !SideQuestKills_IsEnemyKill(victim, attacker))
	{
		return;
	}
	int team = SideQuestKills_Team(attacker);
	g_flSqRaceScore[team] = 1.0;
	SideQuestKills_Credit(attacker);
	if (SideQuestKills_Team(assister) == team)
	{
		SideQuestKills_Credit(assister);
	}
	char result[SQ_KILLS_RESULT_LEN];
	FormatEx(result, sizeof(result), "%s is down", s_sSqTargetName[hit]);
	SideQuestKills_Win(team, result);
}

/** Each team sees "Kill" over the other team's target and "Protect" over its own. */
void SideQuestTarget_Markers()
{
	char text[48];
	float none[3];
	for (int team = SQ_TEAM_RED; team <= SQ_TEAM_BLU; team++)
	{
		int client = SideQuestTarget_Get(team);
		if (client == 0 || !IsPlayerAlive(client))
		{
			continue;
		}
		FormatEx(text, sizeof(text), "Kill: %s", s_sSqTargetName[team]);
		SideQuestHud_MarkFor(SQ_ANNOTATION_ID + 8 + team, client, none, text, SideQuest_Enemy(team));
		FormatEx(text, sizeof(text), "Protect: %s", s_sSqTargetName[team]);
		SideQuestHud_MarkFor(SQ_ANNOTATION_ID + 10 + team, client, none, text, team);
	}
}

/** "RED target Name / BLU target Name". */
void SideQuestTarget_Score(char[] out, int maxlen)
{
	FormatEx(out, maxlen, "RED target %s / BLU target %s", s_sSqTargetName[SQ_TEAM_RED], s_sSqTargetName[SQ_TEAM_BLU]);
}

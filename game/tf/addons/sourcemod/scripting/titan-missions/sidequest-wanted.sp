// titan-missions: the Wanted race (#941 item 2). The top fragger among the
// humans on RED and BLU (most kills this map, a tie drawn at random) gets a
// bounty: an outline through walls and a WANTED marker. The other team wins
// the moment one of its players kills them (killer and assister are paid);
// their own team wins when the clock (titan_sidequests_wanted_seconds, 120 s)
// runs out first, and pays whoever stayed near them. A suicide or a fall
// keeps the bounty on them. If they leave the server or their team, the
// bounty moves on to the next top fragger; with nobody left the race fails.
// An AFK player never gets it, and one who goes AFK passes it to a teammate,
// not within SQ_ROLE_HURT seconds of taking damage (#1957, sidequest-afk.sp).

static int s_iSqWantedUserId;
static int s_iSqWantedTeam;
static char s_sSqWantedName[MAX_NAME_LENGTH];

void SideQuestWanted_Reset()
{
	s_iSqWantedUserId = 0;
	s_iSqWantedTeam = 0;
	s_sSqWantedName[0] = '\0';
}

/**
 * The top fragger (a human on RED or BLU, or only on `side`) who is not AFK,
 * never the player with `skipUserId`; 0 when none. Players with fresh input
 * go before those without.
 */
static int SideQuestWanted_Pick(int skipUserId, int side = 0)
{
	for (int least = SQ_ROLE_READY; least >= SQ_ROLE_QUIET; least--)
	{
		int frags[MAXPLAYERS + 1];
		bool eligible[MAXPLAYERS + 1];
		for (int client = 1; client <= MaxClients; client++)
		{
			if (SideQuestRole_Rank(client) < least || GetClientUserId(client) == skipUserId)
			{
				continue;
			}
			int team = GetClientTeam(client);
			if (side == 0 ? (team == SQ_TEAM_RED || team == SQ_TEAM_BLU) : team == side)
			{
				eligible[client] = true;
				frags[client] = GetClientFrags(client);
			}
		}
		int best = SideQuest_TopFragger(frags, eligible, MaxClients + 1, GetRandomInt(0, 9999));
		if (best > 0)
		{
			return best;
		}
	}
	return 0;
}

/** Puts the bounty on `client`; `moved` says in chat what the last one did ("left"), "" for the first. */
static void SideQuestWanted_Set(int client, const char[] moved)
{
	s_iSqWantedUserId = GetClientUserId(client);
	s_iSqWantedTeam = GetClientTeam(client);
	Titan_CleanClientName(client, s_sSqWantedName, sizeof(s_sSqWantedName));
	SideQuestKills_Glow(client, true);
	char label[8];
	char enemy[8];
	SideQuest_TeamLabel(s_iSqWantedTeam, label, sizeof(label));
	SideQuest_TeamLabel(SideQuest_Enemy(s_iSqWantedTeam), enemy, sizeof(enemy));
	Titan_PrintPlain(client, "%sYou are WANTED\x01: %s wins if they kill you. Stay alive until the clock runs out.", QL_COLOR_MYTHIC, enemy);
	if (moved[0] != '\0')
	{
		char name[TITAN_CHAT_NAME_BYTES];
		QL_FormatName(client, name, sizeof(name));
		Titan_PrintNamed(0, "%sTEAM CONTRACT\x01: the WANTED player %s. The bounty moves on to %s\x01 (%s).", QL_COLOR_MYTHIC, moved, name, label);
	}
}

bool SideQuestWanted_Setup(char[] why, int maxlen)
{
	int client = SideQuestWanted_Pick(0);
	if (client == 0)
	{
		strcopy(why, maxlen, "nobody on RED or BLU to put a bounty on");
		return false;
	}
	SideQuestWanted_Set(client, "");
	strcopy(g_sSqGoal, SQ_GOAL_LEN, "Kill the WANTED top fragger, or keep them alive if they are yours");
	return true;
}

/** The wanted player, 0 when they left the server or their team. */
int SideQuestWanted_Get()
{
	int client = GetClientOfUserId(s_iSqWantedUserId);
	if (client == 0 || !QL_IsHuman(client) || GetClientTeam(client) != s_iSqWantedTeam)
	{
		return 0;
	}
	return client;
}

int SideQuestWanted_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	if (g_iSqKillsWinner != 0)
	{
		return SideQuestRace_Decide(g_iSqKillsWinner, why, whyLen);
	}
	int client = SideQuestWanted_Get();
	if (client == 0)
	{
		int gone = GetClientOfUserId(s_iSqWantedUserId);
		if (gone != 0)
		{
			SideQuestKills_Glow(gone, false); // switched team: no longer wanted
		}
		client = SideQuestWanted_Pick(s_iSqWantedUserId);
		if (client == 0)
		{
			strcopy(why, whyLen, "the WANTED player left and nobody is left to carry the bounty");
			return -1;
		}
		SideQuestWanted_Set(client, "left");
	}
	else if (SideQuestRole_Leaves(client))
	{
		int next = SideQuestWanted_Pick(s_iSqWantedUserId, s_iSqWantedTeam);
		if (next != 0)
		{
			LogMessage("Team contract wanted: %N went AFK, the bounty is on %N now", client, next);
			SideQuestKills_Glow(client, false);
			SideQuestWanted_Set(next, "went AFK");
			client = next;
		}
	}
	bool alive = IsPlayerAlive(client);
	if (alive)
	{
		SideQuestKills_Glow(client, true); // a respawn can clear it
		SideQuestKills_Credit(client);
		SideQuestKills_CreditGuards(client, s_iSqWantedTeam);
	}
	char label[8];
	SideQuest_TeamLabel(s_iSqWantedTeam, label, sizeof(label));
	FormatEx(status, maxlen, "Bounty on %s (%s)%s", s_sSqWantedName, label, alive ? "" : ", respawning");
	if (!timeUp)
	{
		return 0;
	}
	char result[SQ_KILLS_RESULT_LEN];
	FormatEx(result, sizeof(result), "%s survived the bounty", s_sSqWantedName);
	SideQuestKills_Win(SideQuest_WantedWinner(s_iSqWantedTeam, 0, true), result);
	return SideQuestRace_Decide(g_iSqKillsWinner, why, whyLen);
}

/** A kill of the wanted player by the other team wins it for them; a suicide or a fall does not. */
void SideQuestWanted_OnDeath(int victim, int attacker, int assister)
{
	if (s_iSqWantedUserId == 0 || GetClientUserId(victim) != s_iSqWantedUserId || !SideQuestKills_IsEnemyKill(victim, attacker))
	{
		return;
	}
	int team = SideQuestKills_Team(attacker);
	int winner = SideQuest_WantedWinner(s_iSqWantedTeam, team, false);
	if (winner == 0)
	{
		return;
	}
	SideQuestKills_Credit(attacker);
	if (SideQuestKills_Team(assister) == team)
	{
		SideQuestKills_Credit(assister);
	}
	char label[8];
	char result[SQ_KILLS_RESULT_LEN];
	SideQuest_TeamLabel(team, label, sizeof(label));
	FormatEx(result, sizeof(result), "%s claimed the bounty on %s", label, s_sSqWantedName);
	SideQuestKills_Win(winner, result);
}

void SideQuestWanted_Markers()
{
	int client = SideQuestWanted_Get();
	if (client == 0 || !IsPlayerAlive(client))
	{
		return;
	}
	char text[48];
	FormatEx(text, sizeof(text), "WANTED: %s", s_sSqWantedName);
	float none[3];
	SideQuestHud_Mark(SQ_ANNOTATION_ID + 10, client, none, text);
}

/** "bounty on Name (RED)". */
void SideQuestWanted_Score(char[] out, int maxlen)
{
	char label[8];
	SideQuest_TeamLabel(s_iSqWantedTeam, label, sizeof(label));
	FormatEx(out, maxlen, "bounty on %s (%s)", s_sSqWantedName, label);
}

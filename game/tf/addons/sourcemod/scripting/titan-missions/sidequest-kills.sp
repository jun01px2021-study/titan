// titan-missions: the kill races (#941 items 2, 8, 9, 10) and every kind one
// player wins for the team (sidequest-race.sp has the shared race rules).
// Kinds: wanted (sidequest-wanted.sp), king (sidequest-king.sp), wager
// (sidequest-wager.sp), pumpkin (sidequest-pumpkin.sp), target
// (sidequest-target.sp, #1588), quiz (sidequest-quiz.sp, #1588) and the quick
// kinds (sidequest-quick.sp, #1370); the pure rules are in
// sidequest-kills-pure.sp and sidequest-quick-rules.sp. This file sends each
// call of the director and the kinds to the running kind, keeps the outline we
// put on players (TF2's own m_bGlowEnabled) and the end line ("the BLU King
// fell"). Every end (won, failed, round end, map end, stop, unload) goes
// through SideQuestKills_End: outlines off, pumpkins gone, state reset.

int g_iSqKillsWinner;                        // the team that has won it, 0 while it runs
char g_sSqKillsResult[SQ_KILLS_RESULT_LEN];  // "the BLU King fell", for the end line
bool g_bSqKillsGlow[MAXPLAYERS + 1];         // the outline on this player is ours to take back

void SideQuestKills_OnMapStart()
{
	for (int client = 0; client <= MaxClients; client++)
	{
		g_bSqKillsGlow[client] = false;
	}
	g_iSqKillsWinner = 0;
	g_sSqKillsResult[0] = '\0';
	SideQuestPumpkin_OnMapStart();
}

/**
 * Adds the kinds of this file that could start now to `set`: the kill races
 * need two teams with humans, as any race; the quiz and the quick kinds only a
 * map where team contracts may run.
 */
void SideQuestKills_Feasible(bool set[SQ_KIND_COUNT])
{
	if (!SideQuest_MapBlocked())
	{
		for (int kind = SQ_KIND_TYPEWORD; kind <= SQ_KIND_REVERSE; kind++)
		{
			set[kind] = true;
		}
		set[SQ_KIND_QUIZ] = SideQuestQuiz_Ready();
		if (QL_IsMvM())
		{
			set[SQ_KIND_CLASS] = false; // a class change costs the upgrades there
		}
	}
	char why[8];
	if (!SideQuestRace_Allowed(why, sizeof(why)))
	{
		return;
	}
	set[SQ_KIND_WANTED] = true;
	set[SQ_KIND_KING] = true;
	set[SQ_KIND_WAGER] = true;
	set[SQ_KIND_PUMPKIN] = true;
	set[SQ_KIND_TARGET] = true;
}

bool SideQuestKills_Setup(char[] why, int maxlen)
{
	g_flSqRaceScore[SQ_TEAM_RED] = 0.0;
	g_flSqRaceScore[SQ_TEAM_BLU] = 0.0;
	g_iSqKillsWinner = 0;
	g_sSqKillsResult[0] = '\0';
	if (!SideQuest_IsAskKind(g_iSqKind) && !SideQuestRace_Allowed(why, maxlen))
	{
		return false;
	}
	switch (g_iSqKind)
	{
		case SQ_KIND_WANTED:
		{
			return SideQuestWanted_Setup(why, maxlen);
		}
		case SQ_KIND_KING:
		{
			return SideQuestKing_Setup(why, maxlen);
		}
		case SQ_KIND_WAGER:
		{
			return SideQuestWager_Setup();
		}
		case SQ_KIND_PUMPKIN:
		{
			return SideQuestPumpkin_Setup(why, maxlen);
		}
		case SQ_KIND_TARGET:
		{
			return SideQuestTarget_Setup(why, maxlen);
		}
		case SQ_KIND_QUIZ:
		{
			return SideQuestQuiz_Setup(why, maxlen);
		}
	}
	return SideQuestQuick_Setup(why, maxlen);
}

int SideQuestKills_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	switch (g_iSqKind)
	{
		case SQ_KIND_WANTED:
		{
			return SideQuestWanted_Tick(timeUp, status, maxlen, why, whyLen);
		}
		case SQ_KIND_KING:
		{
			return SideQuestKing_Tick(timeUp, status, maxlen, why, whyLen);
		}
		case SQ_KIND_WAGER:
		{
			return SideQuestWager_Tick(timeUp, status, maxlen, why, whyLen);
		}
		case SQ_KIND_PUMPKIN:
		{
			return SideQuestPumpkin_Tick(timeUp, status, maxlen, why, whyLen);
		}
		case SQ_KIND_TARGET:
		{
			return SideQuestTarget_Tick(timeUp, status, maxlen, why, whyLen);
		}
		case SQ_KIND_QUIZ:
		{
			return SideQuestQuiz_Tick(timeUp, status, maxlen, why, whyLen);
		}
	}
	return SideQuestQuick_Tick(timeUp, status, maxlen, why, whyLen);
}

void SideQuestKills_Markers()
{
	switch (g_iSqKind)
	{
		case SQ_KIND_WANTED:
		{
			SideQuestWanted_Markers();
		}
		case SQ_KIND_KING:
		{
			SideQuestKing_Markers();
		}
		case SQ_KIND_PUMPKIN:
		{
			SideQuestPumpkin_Markers();
		}
		case SQ_KIND_TARGET:
		{
			SideQuestTarget_Markers();
		}
		// The wager, the quiz and the quick kinds have nothing to mark.
	}
}

/** player_death while a kill race runs (the director sends the whole event). */
void SideQuestKills_OnDeath(Event event)
{
	if ((event.GetInt("death_flags") & SQ_DEATH_FEIGN) != 0 || g_iSqKillsWinner != 0)
	{
		return;
	}
	int victim = GetClientOfUserId(event.GetInt("userid"));
	if (victim <= 0 || !IsClientInGame(victim))
	{
		return;
	}
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	int assister = GetClientOfUserId(event.GetInt("assister"));
	switch (g_iSqKind)
	{
		case SQ_KIND_WANTED:
		{
			SideQuestWanted_OnDeath(victim, attacker, assister);
		}
		case SQ_KIND_KING:
		{
			SideQuestKing_OnDeath(victim, attacker, assister);
		}
		case SQ_KIND_WAGER:
		{
			SideQuestWager_OnDeath(victim, attacker, event.GetInt("customkill"), event.GetInt("inflictor_entindex"));
		}
		case SQ_KIND_PUMPKIN:
		{
			SideQuestPumpkin_OnDeath(victim, attacker, event.GetInt("customkill"), event.GetInt("inflictor_entindex"));
		}
		case SQ_KIND_TARGET:
		{
			SideQuestTarget_OnDeath(victim, attacker, assister);
		}
		case SQ_KIND_KILLTYPE:
		{
			SideQuestQuick_OnDeath(victim, attacker, event.GetInt("customkill"), event.GetInt("inflictor_entindex"), event.GetInt("damagebits"));
		}
	}
}

/** The team of a client that may score for a race (bots too, not our own NPCs), else 0. */
int SideQuestKills_Team(int client)
{
	if (client <= 0 || client > MaxClients || !IsClientInGame(client) || g_bSqBot[client])
	{
		return 0;
	}
	int team = GetClientTeam(client);
	return team == SQ_TEAM_RED || team == SQ_TEAM_BLU ? team : 0;
}

/** A kill of `victim` by `attacker` that counts: the other team, not a suicide. */
bool SideQuestKills_IsEnemyKill(int victim, int attacker)
{
	return SideQuest_IsEnemyKill(SideQuestKills_Team(victim), SideQuestKills_Team(attacker), victim == attacker);
}

/** `client` (a human) helped its team: paid if the team wins. */
void SideQuestKills_Credit(int client)
{
	if (QL_IsHuman(client) && !g_bSqBot[client])
	{
		g_bSqContributor[client] = true;
	}
}

/** Humans of `team` alive within SQ_NEAR of `client` become contributors (guarding the King or the wanted). */
void SideQuestKills_CreditGuards(int client, int team)
{
	float at[3];
	float pos[3];
	GetClientAbsOrigin(client, at);
	for (int other = 1; other <= MaxClients; other++)
	{
		if (other == client || !QL_IsHuman(other) || GetClientTeam(other) != team || !IsPlayerAlive(other))
		{
			continue;
		}
		GetClientAbsOrigin(other, pos);
		if (GetVectorDistance(at, pos) <= SQ_NEAR)
		{
			g_bSqContributor[other] = true;
		}
	}
}

/** The race is won by `team`; `result` names how ("the BLU King fell"). The next tick ends it. */
void SideQuestKills_Win(int team, const char[] result)
{
	if (g_iSqKillsWinner == 0)
	{
		g_iSqKillsWinner = team;
		strcopy(g_sSqKillsResult, sizeof(g_sSqKillsResult), result);
	}
}

/**
 * `client` was the first to answer or do it (the quiz and the quick kinds):
 * their team wins and they are paid. A teammate who is right before the next
 * tick is paid too. The task goes to everyone, so a player of either team
 * counts, also when one team was drawn (#1588). Bots do not count.
 */
void SideQuestKills_First(int client)
{
	int team = SideQuestKills_Team(client);
	if (team == 0 || !QL_IsHuman(client))
	{
		return;
	}
	if (g_iSqKillsWinner != 0)
	{
		if (team == g_iSqKillsWinner)
		{
			SideQuestKills_Credit(client);
		}
		return;
	}
	SideQuestKills_Credit(client);
	g_flSqRaceScore[team] = 1.0;
	char name[MAX_NAME_LENGTH];
	char result[SQ_KILLS_RESULT_LEN];
	Titan_CleanClientName(client, name, sizeof(name));
	FormatEx(result, sizeof(result), "%s was first", name);
	SideQuestKills_Win(team, result);
}

/** TF2's outline (through walls) on a player, or off. Only an outline we put on is taken off. */
void SideQuestKills_Glow(int client, bool on)
{
	if (client <= 0 || client > MaxClients)
	{
		return;
	}
	if (!IsClientInGame(client) || !HasEntProp(client, Prop_Send, "m_bGlowEnabled"))
	{
		g_bSqKillsGlow[client] = false;
		return;
	}
	if (on)
	{
		if (GetEntProp(client, Prop_Send, "m_bGlowEnabled") == 0)
		{
			SetEntProp(client, Prop_Send, "m_bGlowEnabled", 1);
			g_bSqKillsGlow[client] = true;
		}
		return;
	}
	if (g_bSqKillsGlow[client])
	{
		SetEntProp(client, Prop_Send, "m_bGlowEnabled", 0);
	}
	g_bSqKillsGlow[client] = false;
}

/** The score or how it ended, for the HUD, the marker and the end line. */
void SideQuestKills_Score(char[] out, int maxlen)
{
	if (g_sSqKillsResult[0] != '\0')
	{
		strcopy(out, maxlen, g_sSqKillsResult);
		return;
	}
	switch (g_iSqKind)
	{
		case SQ_KIND_WANTED:
		{
			SideQuestWanted_Score(out, maxlen);
		}
		case SQ_KIND_KING:
		{
			strcopy(out, maxlen, "both Kings stand");
		}
		case SQ_KIND_WAGER:
		{
			SideQuestWager_Score(out, maxlen);
		}
		case SQ_KIND_PUMPKIN:
		{
			SideQuestPumpkin_Score(out, maxlen);
		}
		case SQ_KIND_TARGET:
		{
			SideQuestTarget_Score(out, maxlen);
		}
		default:
		{
			strcopy(out, maxlen, "RED 0 / BLU 0"); // the first answer ends it
		}
	}
}

/** Every end: outlines off, pumpkins gone, state reset (from SideQuestRace_End and the plugin's end). */
void SideQuestKills_End()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_bSqKillsGlow[client])
		{
			SideQuestKills_Glow(client, false);
		}
	}
	SideQuestWanted_Reset();
	SideQuestKing_Reset();
	SideQuestPumpkin_Remove();
	SideQuestTarget_Reset();
	SideQuestQuiz_Reset();
	SideQuestQuick_Reset();
	g_iSqKillsWinner = 0;
	g_sSqKillsResult[0] = '\0';
}

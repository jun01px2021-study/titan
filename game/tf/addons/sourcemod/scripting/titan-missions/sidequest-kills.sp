// titan-missions: the kill races (#941 items 2, 8, 9, 10), RED and BLU races
// decided by kills instead of a zone (sidequest-race.sp has the shared race
// rules). Kinds: wanted (sidequest-wanted.sp), king (sidequest-king.sp),
// wager (sidequest-wager.sp) and pumpkin (sidequest-pumpkin.sp); their pure
// rules are in sidequest-kills-pure.sp. This file sends each call of the
// director and the kinds to the running kind, keeps the outline we put on
// players (TF2's own m_bGlowEnabled) and the end line ("the BLU King fell").
// Every end (won, failed, round end, map end, stop, unload) goes through
// SideQuestKills_End: outlines off, pumpkins gone, state reset.

#define SQ_KILLS_RESULT_LEN 64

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

/** The kill races that could start now (one bit a kind): two teams with humans, as any race. */
int SideQuestKills_Feasible()
{
	char why[8];
	if (!SideQuestRace_Allowed(why, sizeof(why)))
	{
		return 0;
	}
	return (1 << SQ_KIND_WANTED) | (1 << SQ_KIND_KING) | (1 << SQ_KIND_WAGER) | (1 << SQ_KIND_PUMPKIN);
}

bool SideQuestKills_Setup(char[] why, int maxlen)
{
	g_flSqRaceScore[SQ_TEAM_RED] = 0.0;
	g_flSqRaceScore[SQ_TEAM_BLU] = 0.0;
	g_iSqKillsWinner = 0;
	g_sSqKillsResult[0] = '\0';
	if (!SideQuestRace_Allowed(why, maxlen))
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
	}
	strcopy(why, maxlen, "this kind is not on this server yet");
	return false;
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
	}
	return 0;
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
		// The wager has nothing to mark: any enemy is fair game.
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
		default:
		{
			SideQuest_KillScoreText(g_flSqRaceScore[SQ_TEAM_RED], g_flSqRaceScore[SQ_TEAM_BLU], "pumpkin kills", out, maxlen);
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
	g_iSqKillsWinner = 0;
	g_sSqKillsResult[0] = '\0';
}

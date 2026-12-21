// titan-missions: Merasmus' wager race (#941 item 8), the call-out without
// the Merasmus NPC. At the start a random challenge is called: MELEE ONLY
// (a kill with the killer's melee weapon), HEADSHOTS ONLY (TF2's headshot
// kills) or AIRSHOTS ONLY (a projectile kill of an enemy off the ground).
// Every such kill of the other team scores for the killer's team (bots too,
// only humans are paid). When the clock (titan_sidequests_wager_seconds,
// 120 s) runs out the team with more wins; a tie or no score fails.

static int s_iSqWager = SQ_WAGER_MELEE;

/** Always starts (any class can score some way, players may switch). */
bool SideQuestWager_Setup()
{
	s_iSqWager = SideQuest_WagerPick(GetRandomInt(0, 9999));
	FormatEx(g_sSqGoal, SQ_GOAL_LEN, "Merasmus calls %s: the team with more %s before the clock runs out wins",
		g_sSqWagerCalls[s_iSqWager], g_sSqWagerNames[s_iSqWager]);
	return true;
}

/** The killer swung their melee weapon (melee damage has the player as inflictor). */
static bool SideQuestWager_IsMelee(int attacker, int inflictor)
{
	if (inflictor != attacker || !IsPlayerAlive(attacker))
	{
		return false;
	}
	int weapon = GetEntPropEnt(attacker, Prop_Send, "m_hActiveWeapon");
	return weapon > MaxClients && weapon == GetPlayerWeaponSlot(attacker, TFWeaponSlot_Melee);
}

/** The victim was in the air: off the ground and not swimming. */
static bool SideQuestWager_IsAirborne(int victim)
{
	return (GetEntityFlags(victim) & FL_ONGROUND) == 0 && GetEntProp(victim, Prop_Data, "m_nWaterLevel") < 2
		&& GetEntityMoveType(victim) != MOVETYPE_NOCLIP;
}

/** A projectile did it (tf_projectile_rocket, _pipe, _arrow, _flare, ...). */
static bool SideQuestWager_IsProjectile(int inflictor)
{
	if (inflictor <= MaxClients || !IsValidEntity(inflictor))
	{
		return false;
	}
	char classname[64];
	GetEntityClassname(inflictor, classname, sizeof(classname));
	return StrContains(classname, "tf_projectile_") == 0;
}

void SideQuestWager_OnDeath(int victim, int attacker, int customkill, int inflictor)
{
	if (!SideQuestKills_IsEnemyKill(victim, attacker))
	{
		return;
	}
	bool melee = s_iSqWager == SQ_WAGER_MELEE && SideQuestWager_IsMelee(attacker, inflictor);
	bool airborne = s_iSqWager == SQ_WAGER_AIRSHOT && SideQuestWager_IsAirborne(victim);
	bool projectile = airborne && SideQuestWager_IsProjectile(inflictor);
	if (!SideQuest_WagerCounts(s_iSqWager, melee, customkill, airborne, projectile))
	{
		return;
	}
	g_flSqRaceScore[SideQuestKills_Team(attacker)] += 1.0;
	SideQuestKills_Credit(attacker);
}

int SideQuestWager_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	char score[48];
	SideQuestWager_Score(score, sizeof(score));
	FormatEx(status, maxlen, "%s: %s", g_sSqWagerCalls[s_iSqWager], score);
	if (!timeUp)
	{
		return 0;
	}
	return SideQuestRace_Decide(SideQuest_RaceWinner(g_flSqRaceScore[SQ_TEAM_RED], g_flSqRaceScore[SQ_TEAM_BLU]), why, whyLen);
}

/** "RED 3 / BLU 1 headshots". */
void SideQuestWager_Score(char[] out, int maxlen)
{
	SideQuest_KillScoreText(g_flSqRaceScore[SQ_TEAM_RED], g_flSqRaceScore[SQ_TEAM_BLU], g_sSqWagerNames[s_iSqWager], out, maxlen);
}

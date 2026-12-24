// titan-missions: PvP races of the one-team side quests (#1274) with no game
// state. On a server with RED and BLU (humans on both), every side quest is a
// race: both teams get the same objective (a shared zone, kill count or
// briefcase) or a mirrored one (each team its own Civilian, Engineer, Medic
// or marked player); the first team to finish wins the reward and the other
// fails it. Boss quests and Titan.TF says stay co-op; MvM and one-team modes keep one owner
// team. Needs sidequest-rules.sp and sidequest-rules-race.sp first. Tested
// alone by tests/test-titan-missions-sq-duel.sp. Everything is `stock`.

#define SQ_MODE_TEAM 0 // one team owns it (MvM, one-team modes, a staff start with [red|blue])
#define SQ_MODE_RACE 1 // RED and BLU race for it
#define SQ_MODE_COOP 2 // a boss quest or Titan.TF says: both teams are in it together and every helper is paid

/** A boss quest: both teams work together on PvP, never a race (#1274). */
stock bool SideQuest_IsBossKind(int kind)
{
	return kind == SQ_KIND_TANK;
}

/** Both teams win it together (TEAM_CONTRACT_SHARED of the game contract): a boss quest and Titan.TF says (#1245). */
stock bool SideQuest_IsSharedKind(int kind)
{
	return SideQuest_IsBossKind(kind) || kind == SQ_KIND_SIMON;
}

/**
 * How `kind` runs (SQ_MODE_*). `twoTeams`: RED and BLU both have humans and
 * the mode is not MvM or one-team. `forcedTeam`: staff named a team. The
 * #941 races always race; MvM-only kinds and one-team servers keep one owner.
 */
stock int SideQuest_PlayMode(int kind, bool twoTeams, bool forcedTeam)
{
	if (SideQuest_IsRaceKind(kind))
	{
		return SQ_MODE_RACE;
	}
	if (SideQuest_IsAskKind(kind))
	{
		return twoTeams ? SQ_MODE_RACE : SQ_MODE_TEAM; // both teams get the same question
	}
	if (kind == SQ_KIND_SIMON)
	{
		return SQ_MODE_COOP; // everyone plays for themselves, also with one team on
	}
	if (!twoTeams || SideQuest_MvMOnly(kind))
	{
		return SQ_MODE_TEAM;
	}
	if (SideQuest_IsBossKind(kind))
	{
		return SQ_MODE_COOP;
	}
	return forcedTeam ? SQ_MODE_TEAM : SQ_MODE_RACE;
}

/**
 * Whether the start or end of a contract is reported for both teams. The site
 * takes a win for both only from a shared kind. The quiz and the quick kinds on
 * a one-team server are co-op too, but that one team wins them: reported for
 * both, the site refused the win and nobody was paid (#1945).
 */
stock bool SideQuest_IsBothTeams(int kind, bool coop, bool race, bool won)
{
	if (won)
	{
		return coop && SideQuest_IsSharedKind(kind);
	}
	return coop || race;
}

/**
 * A first-to race (capture, extract, destroy, crits, escort, line, defuse,
 * supply, revive): the team that finished (`redDone`, `bluDone`) wins; both
 * on the same tick: the higher score, a tie fails. -1 when the clock ran out
 * first, 0 while it runs. Returns the winning team (SQ_TEAM_RED or SQ_TEAM_BLU).
 */
stock int SideQuest_DuelFirst(bool redDone, bool bluDone, float red, float blu, bool timeUp)
{
	if (redDone && bluDone)
	{
		int winner = SideQuest_RaceWinner(red, blu);
		return winner != 0 ? winner : -1;
	}
	if (redDone)
	{
		return SQ_TEAM_RED;
	}
	if (bluDone)
	{
		return SQ_TEAM_BLU;
	}
	return timeUp ? -1 : 0;
}

/**
 * A survival race (defend, protect, last stand): the team whose objective
 * fell first (`redDown`, `bluDown`) fails and the other wins; both on the
 * same tick fails both. At the clock the higher of `red` and `blu` (what is
 * left, as whole numbers) wins, a tie fails. 0 while it runs.
 */
stock int SideQuest_DuelSurvive(bool redDown, bool bluDown, float red, float blu, bool timeUp)
{
	if (redDown && bluDown)
	{
		return -1;
	}
	if (redDown)
	{
		return SQ_TEAM_BLU;
	}
	if (bluDown)
	{
		return SQ_TEAM_RED;
	}
	if (!timeUp)
	{
		return 0;
	}
	int winner = SideQuest_RaceWinner(red, blu);
	return winner != 0 ? winner : -1;
}

/** Race kill goal for both teams: `base`, one more for every human past the first of the average team, 1 to `most`. */
stock int SideQuest_DuelCount(int base, int redHumans, int bluHumans, int most)
{
	return SideQuest_ScaledCount(base, 1, (redHumans + bluHumans + 1) / 2, most);
}

/** Defend race: a team's spot drains only while the other team stands in it alone (no idle drain, both start at 100). */
stock float SideQuest_DuelDefendStep(float spot, int mine, int theirs, float drain, float elapsed)
{
	return SideQuest_DefendStep(spot, mine, theirs, drain, 0.0, elapsed);
}

/** Percent (0 to 100, whole) of `part` out of `whole`; 0 when `whole` is 0. */
stock float SideQuest_DuelPercent(int part, int whole)
{
	return whole > 0 ? float(SideQuest_Percent(float(part), float(whole))) : 0.0;
}

/** NPCs (fake clients) `kind`'s race needs: one Engineer, Civilian or Medic a team. */
stock int SideQuest_DuelNpcs(int kind)
{
	switch (kind)
	{
		case SQ_KIND_PROTECT, SQ_KIND_ESCORT, SQ_KIND_MEDIC:
		{
			return 2;
		}
	}
	return 0;
}

/**
 * Whether `kind`'s race fits: `clients` in game now, `npcs` side quest NPCs up,
 * `most` NPCs at once, `maxClients` slots (one stays free for a joining human).
 * When it does not, the quest runs for one team instead (#1274).
 */
stock bool SideQuest_DuelFits(int kind, int clients, int npcs, int most, int maxClients)
{
	int need = SideQuest_DuelNpcs(kind);
	return need == 0 || (npcs + need <= most && clients + need < maxClients);
}

// titan-missions: the rules of the kill races (#941 items 2, 8, 9, 10) with
// no game state: Wanted, King's guard, Merasmus' wager and Pumpkin harvest.
// Needs sidequest-rules.sp first (SQ_KIND_*, SQ_TEAM_*). Tested alone by
// tests/test-titan-missions-sidequests-kills.sp. Everything here is `stock`.

// TF2's player_death customkill values (tf2.inc's TF_CUSTOM_*), here so the
// test (no tf2.inc) has them too.
#define SQ_CUSTOM_HEADSHOT 1
#define SQ_CUSTOM_PENETRATE_HEADSHOT 14 // the Machina's penetrating headshot
#define SQ_CUSTOM_PUMPKIN_BOMB 19
#define SQ_CUSTOM_HEADSHOT_DECAPITATION 51
#define SQ_DEATH_FEIGN 32 // TF_DEATHFLAG_DEADRINGER: a Spy's fake death

#define SQ_KILLS_RESULT_LEN 64 // how it was won, "the BLU King fell"

// Merasmus' wager: the challenge called at the start.
#define SQ_WAGER_MELEE 0
#define SQ_WAGER_HEADSHOT 1
#define SQ_WAGER_AIRSHOT 2
#define SQ_WAGER_COUNT 3

#define SQ_PUMPKIN_MIN 6
#define SQ_PUMPKIN_MAX 12
// Pumpkin harvest (#1306): a destroyed pumpkin scores for the team of the
// player who set it off; each enemy its blast kills is a bonus point.
#define SQ_PUMPKIN_HARVEST_POINTS 1.0
#define SQ_PUMPKIN_BLAST_POINTS 1.0
#define SQ_PUMPKIN_GOAL "Destroy pumpkins: 1 point each, +1 per enemy the blast kills. Most points wins"

stock char g_sSqWagerNames[SQ_WAGER_COUNT][] = { "melee kills", "headshots", "airshots" };
stock char g_sSqWagerCalls[SQ_WAGER_COUNT][] = { "MELEE ONLY", "HEADSHOTS ONLY", "AIRSHOTS ONLY" };

/** A kind sidequest-kills.sp runs: the kill races (kinds 16 to 19, target elimination), and the quiz and the quick kinds, which one player wins too. */
stock bool SideQuest_IsKillRace(int kind)
{
	return kind == SQ_KIND_WANTED || kind == SQ_KIND_KING || kind == SQ_KIND_WAGER || kind == SQ_KIND_PUMPKIN
		|| kind == SQ_KIND_TARGET || SideQuest_IsAskKind(kind);
}

/** A kill that counts for a race: by a player of the other team (RED or BLU), not a suicide. */
stock bool SideQuest_IsEnemyKill(int victimTeam, int attackerTeam, bool self)
{
	if (self || victimTeam == attackerTeam)
	{
		return false;
	}
	return (victimTeam == SQ_TEAM_RED || victimTeam == SQ_TEAM_BLU) && (attackerTeam == SQ_TEAM_RED || attackerTeam == SQ_TEAM_BLU);
}

/** A headshot kill (the Sniper's rifles and Huntsman, the Ambassador, the Machina's penetration). */
stock bool SideQuest_IsHeadshot(int customkill)
{
	return customkill == SQ_CUSTOM_HEADSHOT || customkill == SQ_CUSTOM_PENETRATE_HEADSHOT || customkill == SQ_CUSTOM_HEADSHOT_DECAPITATION;
}

/** A kill by a pumpkin bomb's blast: TF2's kill type, or the bomb itself as the inflictor. */
stock bool SideQuest_IsPumpkinKill(int customkill, bool pumpkinInflictor)
{
	return customkill == SQ_CUSTOM_PUMPKIN_BOMB || pumpkinInflictor;
}

/**
 * Does a kill fit the wager's `challenge`? `melee`: the killer's melee weapon
 * swung it. `airborne`: the victim was off the ground (not swimming).
 * `projectile`: a rocket, pipe, arrow, flare or other projectile did it.
 */
stock bool SideQuest_WagerCounts(int challenge, bool melee, int customkill, bool airborne, bool projectile)
{
	switch (challenge)
	{
		case SQ_WAGER_MELEE:
		{
			return melee;
		}
		case SQ_WAGER_HEADSHOT:
		{
			return SideQuest_IsHeadshot(customkill);
		}
		case SQ_WAGER_AIRSHOT:
		{
			return airborne && projectile;
		}
	}
	return false;
}

/** The wager's challenge for a roll (any int). */
stock int SideQuest_WagerPick(int roll)
{
	return (roll < 0 ? -roll : roll) % SQ_WAGER_COUNT;
}

/**
 * Wanted: the slot (0..count-1) of the top fragger among the `eligible` ones;
 * `roll` breaks a tie among the best. -1 when none is eligible.
 */
stock int SideQuest_TopFragger(const int[] frags, const bool[] eligible, int count, int roll)
{
	int best = -1;
	int ties = 0;
	for (int i = 0; i < count; i++)
	{
		if (!eligible[i])
		{
			continue;
		}
		if (best == -1 || frags[i] > frags[best])
		{
			best = i;
			ties = 1;
		}
		else if (frags[i] == frags[best])
		{
			ties++;
		}
	}
	if (ties < 2)
	{
		return best;
	}
	int pick = (roll < 0 ? -roll : roll) % ties;
	for (int i = 0; i < count; i++)
	{
		if (eligible[i] && frags[i] == frags[best])
		{
			if (pick == 0)
			{
				return i;
			}
			pick--;
		}
	}
	return best;
}

/**
 * Wanted: the winning team, 0 while it runs. `killerTeam` is the team of the
 * enemy who killed the wanted player (0 while nobody has); `timeUp` with the
 * wanted player never killed by an enemy: the wanted team held out.
 */
stock int SideQuest_WantedWinner(int wantedTeam, int killerTeam, bool timeUp)
{
	if (killerTeam != 0 && killerTeam != wantedTeam)
	{
		return killerTeam;
	}
	return timeUp ? wantedTeam : 0;
}

/** King's guard: the winner once `firstFallen` (the team whose King an enemy killed first) is known, else 0. */
stock int SideQuest_KingWinner(int firstFallen)
{
	if (firstFallen == SQ_TEAM_RED)
	{
		return SQ_TEAM_BLU;
	}
	return firstFallen == SQ_TEAM_BLU ? SQ_TEAM_RED : 0;
}

/** Pumpkin harvest: bombs out at once, 6 and one more for every 3 humans, at most 12. */
stock int SideQuest_PumpkinTarget(int humans)
{
	int count = SQ_PUMPKIN_MIN + (humans > 0 ? humans / 3 : 0);
	return count > SQ_PUMPKIN_MAX ? SQ_PUMPKIN_MAX : count;
}

/** Pumpkin harvest's score, both teams' points and pumpkins destroyed: "RED 5 / BLU 1 points (4 / 1 pumpkins)". */
stock void SideQuest_PumpkinScoreText(float red, float blu, int redHarvested, int bluHarvested, char[] out, int maxlen)
{
	FormatEx(out, maxlen, "RED %d / BLU %d points (%d / %d pumpkins)", RoundToFloor(red), RoundToFloor(blu), redHarvested, bluHarvested);
}

/** A kill race's score: "RED 3 / BLU 1 headshots". */
stock void SideQuest_KillScoreText(float red, float blu, const char[] unit, char[] out, int maxlen)
{
	FormatEx(out, maxlen, "RED %d / BLU %d %s", RoundToFloor(red), RoundToFloor(blu), unit);
}

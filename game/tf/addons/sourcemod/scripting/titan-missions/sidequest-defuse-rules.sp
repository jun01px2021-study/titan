// titan-missions: rules of "defuse the bomb" (#1180, Renown's second batch,
// renowntf/renown#281 item 1) with no game state. Tested alone by
// tests/test-titan-missions-sq-defuse.sp. Everything here is `stock`.

#define SQ_DEFUSE_HOLD 15.0        // seconds one defuser needs in the zone
#define SQ_DEFUSE_HOLD_MOST 25.0   // the longest defuse, however big the team
#define SQ_DEFUSE_RATE_MOST 2.0    // three or more defusers work twice as fast
#define SQ_DEFUSE_SLIP 0.5         // an empty zone loses the defuse at half speed
#define SQ_DEFUSE_BEEP_FAST 10     // the bomb beeps every tick in its last seconds

/**
 * Defuse seconds the quest team must fill: SQ_DEFUSE_HOLD, one more for every
 * human past four (they defuse faster together), at most SQ_DEFUSE_HOLD_MOST.
 */
stock float SideQuest_DefuseHold(int humans)
{
	float hold = SQ_DEFUSE_HOLD + float(humans > 4 ? humans - 4 : 0);
	return hold > SQ_DEFUSE_HOLD_MOST ? SQ_DEFUSE_HOLD_MOST : hold;
}

/** How fast `owners` defusers work: 1 alone, half again for each one more, at most SQ_DEFUSE_RATE_MOST. 0 without one. */
stock float SideQuest_DefuseRate(int owners)
{
	if (owners <= 0)
	{
		return 0.0;
	}
	float rate = 1.0 + 0.5 * float(owners - 1);
	return rate > SQ_DEFUSE_RATE_MOST ? SQ_DEFUSE_RATE_MOST : rate;
}

/**
 * One step of the defuse (seconds done of `goal`): it grows while only the
 * quest team stands in the zone, pauses while an enemy is in it, and slips
 * back at SQ_DEFUSE_SLIP speed when the zone is empty. Kept within 0 and `goal`.
 */
stock float SideQuest_DefuseStep(float defused, float goal, int owners, int enemies, float elapsed)
{
	if (enemies == 0)
	{
		defused += owners > 0 ? elapsed * SideQuest_DefuseRate(owners) : -elapsed * SQ_DEFUSE_SLIP;
	}
	if (defused < 0.0)
	{
		return 0.0;
	}
	return defused > goal ? goal : defused;
}

/** 1 defused (won), -1 the clock ran out first (it blows up), else 0. A full bar on the last tick still wins. */
stock int SideQuest_DefuseResult(float defused, float goal, bool timeUp)
{
	if (goal > 0.0 && defused >= goal)
	{
		return 1;
	}
	return timeUp ? -1 : 0;
}

/** Does the bomb beep on this tick? Every tick in the last SQ_DEFUSE_BEEP_FAST seconds, else every fourth (2 s). */
stock bool SideQuest_DefuseBeeps(int left, int tick)
{
	return left <= SQ_DEFUSE_BEEP_FAST || tick % 4 == 0;
}

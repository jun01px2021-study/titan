// titan-mvm: the pure part of Halloween bosses in MvM waves (#883, ported from Renown's
// bosses.inc, bosses_summon.inc and bosses_end.inc, AGPL-3.0), no game state: which boss comes,
// how much health it gets, when a wave is due, how good a spawn spot is and when it counts as
// defeated. Included before boss.sp by titan-mvm.sp and by tests/test-titan-mvm-bosses.sp on its
// own. Needs <sourcemod>.
//
// The Horseless Headless Horsemann is not in the pool: it crashes servers (see
// titan-seasonal/boss.sp), so there is no way to turn it on.

#define BOSS_NONE -1
#define BOSS_MONOCULUS 0
#define BOSS_MERASMUS 1
#define BOSS_SKELETON_KING 2
#define BOSS_TYPES 3

#define BOSS_HEALTH_MAX 50000000 // never more health than this, x1000 or not
#define BOSS_GRACE_SECONDS 60    // TF2's own boss lifetime runs this much longer than ours

// Stock TF2 effects for the arrival and the exit (boss.sp and boss-spawn.sp).
#define BOSS_VANISH_PARTICLE "ghost_appearation"
#define BOSS_ARRIVE_SOUND "Halloween.spell_spawn_boss"
#define BOSS_VANISH_SOUND "Halloween.spell_spawn_boss_disappear"

// Spawn spot score: distance from the spot to the nearest defender, in units.
#define BOSS_SPOT_MIN 700.0
#define BOSS_SPOT_MAX 2400.0
#define BOSS_SPOT_BEST 1300.0
#define BOSS_SPOT_OUT 50000.0     // added when the nearest defender is too close or too far
#define BOSS_SPOT_NO_MERC 100000.0 // no living defender at all

stock const char g_sBossNames[BOSS_TYPES][] = { "MONOCULUS!", "Merasmus", "The Skeleton King" };
stock const char g_sBossClasses[BOSS_TYPES][] = { "eyeball_boss", "merasmus", "tf_zombie" };

// Health like titan's seasonal bosses (titan-seasonal/boss.sp) for MONOCULUS and Merasmus, and
// Renown's for the Skeleton King: base plus this much per defender.
stock const int g_iBossBaseHealth[BOSS_TYPES] = { 8000, 33750, 2500 };
stock const int g_iBossDefenderHealth[BOSS_TYPES] = { 200, 2500, 800 };

/**
 * Health of a boss: base plus per defender (at least 1 defender), times `percent` / 100, times
 * the x1000 factor (1.0 without TF2x1000). Between 1 and BOSS_HEALTH_MAX.
 */
stock int Boss_Health(int type, int defenders, float percent, float x1000)
{
	if (type < 0 || type >= BOSS_TYPES)
	{
		return 1;
	}
	if (defenders < 1)
	{
		defenders = 1;
	}
	if (x1000 < 1.0)
	{
		x1000 = 1.0;
	}
	float health = float(g_iBossBaseHealth[type] + g_iBossDefenderHealth[type] * defenders) * percent / 100.0 * x1000;
	if (health >= float(BOSS_HEALTH_MAX))
	{
		return BOSS_HEALTH_MAX;
	}
	if (health < 1.0)
	{
		return 1;
	}
	return RoundToNearest(health);
}

/** One hit on a boss: at most `cap` (0 or less means no cap). */
stock float Boss_CapHit(float damage, float cap)
{
	if (cap <= 0.0 || damage <= cap)
	{
		return damage;
	}
	return cap;
}

/** A boss joins the next wave after `cleared` cleared waves: every `every` waves. */
stock bool Boss_Due(int cleared, int every)
{
	return every > 0 && cleared > 0 && cleared % every == 0;
}

/** The next boss from a roll (0 or more): any type but `last`, which came the time before. */
stock int Boss_PickType(int last, int roll)
{
	if (roll < 0)
	{
		roll = -roll;
	}
	if (last < 0 || last >= BOSS_TYPES)
	{
		return roll % BOSS_TYPES;
	}
	int type = roll % (BOSS_TYPES - 1);
	return type >= last ? type + 1 : type;
}

/** The boss type a command names ("monoculus", "eye", "merasmus", "skeleton", "king"), or BOSS_NONE. */
stock int Boss_ParseType(const char[] text)
{
	if (StrContains(text, "mono", false) != -1 || StrContains(text, "eye", false) != -1)
	{
		return BOSS_MONOCULUS;
	}
	if (StrContains(text, "meras", false) != -1)
	{
		return BOSS_MERASMUS;
	}
	if (StrContains(text, "skel", false) != -1 || StrContains(text, "king", false) != -1)
	{
		return BOSS_SKELETON_KING;
	}
	return BOSS_NONE;
}

/**
 * How good a spawn spot is (lower is better): how far the nearest defender is from the best
 * distance. Too close or too far adds BOSS_SPOT_OUT, no defender at all is BOSS_SPOT_NO_MERC.
 */
stock float Boss_SpotScore(float nearest, bool anyMerc)
{
	if (!anyMerc)
	{
		return BOSS_SPOT_NO_MERC;
	}
	float off = FloatAbs(nearest - BOSS_SPOT_BEST);
	if (nearest < BOSS_SPOT_MIN || nearest > BOSS_SPOT_MAX)
	{
		return BOSS_SPOT_OUT + off;
	}
	return off;
}

/** "2:00" for 120 seconds. */
stock void Boss_FormatClock(int seconds, char[] out, int maxlen)
{
	if (seconds < 0)
	{
		seconds = 0;
	}
	Format(out, maxlen, "%d:%02d", seconds / 60, seconds % 60);
}

/**
 * A boss that is gone counts as defeated when it left before its time ran out and it was out
 * of health or took damage. The Skeleton King sends no death event, so this covers all three.
 */
stock bool Boss_WasDefeated(bool beforeDeadline, int lastHealth, int damage)
{
	return beforeDeadline && (lastHealth <= 0 || damage > 0);
}

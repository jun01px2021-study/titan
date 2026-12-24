// titan-mvm: the pure part of the dispenser's sentry refill (#1929), no game state. Included before
// sentry-refill.sp by titan-mvm.sp and by tests/test-titan-mvm-sentry-refill.sp. Needs <sourcemod>.

#define REFILL_SECONDS 5.0        // between two refills
#define REFILL_RADIUS 256.0       // from the dispenser to the sentry
#define REFILL_SHELLS 10          // each time, for every level of the dispenser: a wrench hit gives 40
#define REFILL_ROCKETS 1          // each time: a wrench hit gives 8, and a level 3 sentry fires one in 3 seconds
#define REFILL_MAX_SHELLS_1 150   // TF2's own room for shells in a level 1 sentry
#define REFILL_MAX_SHELLS 200     // and in one of level 2 or 3
#define REFILL_MAX_ROCKETS 20
#define REFILL_MAX_TIMES 100      // an ammo upgrade never makes the room bigger than this many times TF2's own

/** Shells a dispenser of this level gives each time. */
stock int Refill_Shells(int level)
{
	return REFILL_SHELLS * (level < 1 ? 1 : (level > 3 ? 3 : level));
}

/** Rockets each time: only a level 3 sentry fires them. */
stock int Refill_Rockets(int sentryLevel)
{
	return sentryLevel >= 3 ? REFILL_ROCKETS : 0;
}

/** TF2's own room for shells in a sentry of this level. */
stock int Refill_StockShells(int sentryLevel)
{
	return sentryLevel <= 1 ? REFILL_MAX_SHELLS_1 : REFILL_MAX_SHELLS;
}

/** The room read from the sentry, or TF2's own when that cannot be right. */
stock int Refill_Max(int read, int own)
{
	return read > 0 && read <= own * REFILL_MAX_TIMES ? read : own;
}

/** The ammo after `add` more, never past `max`. More than `max` stays as it is. */
stock int Refill_After(int ammo, int max, int add)
{
	if (ammo >= max)
	{
		return ammo;
	}
	return ammo + add > max ? max : ammo + add;
}

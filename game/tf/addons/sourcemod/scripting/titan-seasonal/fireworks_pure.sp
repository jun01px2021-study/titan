// titan-seasonal: the pure part of the MvM victory fireworks
// (titantf/titan#1328, #1524): when they open, go on and end. How many bursts
// and sounds there are in each part is in newyear_show_pure.sp (#1540).
// And when the show of a Fireworks Show item can start (#1979, fireworks_item.sp).
// Included by titan-seasonal.sp and by tests/test-titan-seasonal.sp
// (`bun run game:test:sm`). Needs <sourcemod>, <titan/common/fireworks> and
// newyear_pure.sp first.

#define VICTORY_SECONDS    30      // the full show lasts this long, its finale included
#define VICTORY_SETTLE     12      // a win may leave the round in setup: only a setup begun after this ends it
#define VICTORY_RADIUS     700.0   // launch spots this far from a RED player or spawn at most
#define VICTORY_HEIGHT     1000.0  // and burst this high over the ground at most
#define VICTORY_FOREVER    0x7FFFFFFF // "until": the mission or the map ends it

enum FwStep
{
	FwStep_Opening,                // the full show
	FwStep_Steady,                 // light bursts after it
	FwStep_Done
}

/** Where a victory show stands: the full part ends at `openUntil`, the rest at `until`. */
FwStep Fw_VictoryStep(int now, int openUntil, int until)
{
	if (now >= until)
	{
		return FwStep_Done;
	}
	return now < openUntil ? FwStep_Opening : FwStep_Steady;
}

/**
 * A new wave setup began: the round is in setup now and was not before. Until
 * the win has `settled` it only watches, since a win itself can leave the round
 * in setup.
 */
bool Fw_SetupBegan(bool settled, bool before, bool now)
{
	return settled && now && !before;
}

/** Another mission is loaded (an unknown name on either side says nothing). */
bool Fw_MissionChanged(const char[] before, const char[] now)
{
	return before[0] != '\0' && now[0] != '\0' && !StrEqual(before, now, false);
}

/** When the next item's show can start after one that ended at `endedAt`. */
int Fw_ItemReadyAt(int endedAt)
{
	return endedAt + TITAN_FIREWORKS_WAIT;
}

/** Seconds of that wait left. */
int Fw_ItemWait(int readyAt, int now)
{
	return readyAt > now ? readyAt - now : 0;
}

/** An item's show begun now would run into the countdown to the midnight `at`. */
bool Fw_MeetsNewYear(int now, int at)
{
	return at > now && at - now <= NY_HEADS_UP + TITAN_FIREWORKS_SECONDS;
}

/** Whether an item's show can start, or the first thing in its way. `wait` in seconds, `used` and `limit` in edicts. */
TitanFireworks Fw_ItemCheck(bool on, bool newYear, bool running, int wait, bool openSky, int used, int limit)
{
	if (!on)
	{
		return TitanFireworks_Off;
	}
	if (newYear)
	{
		return TitanFireworks_NewYear;
	}
	if (running)
	{
		return TitanFireworks_Running;
	}
	if (wait > 0)
	{
		return TitanFireworks_Wait;
	}
	if (!openSky)
	{
		return TitanFireworks_NoSky;
	}
	return used > limit ? TitanFireworks_Full : TitanFireworks_Ready;
}

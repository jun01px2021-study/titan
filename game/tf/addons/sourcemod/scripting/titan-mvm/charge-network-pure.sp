// titan-mvm: the pure rules of the network's Overcharge Storms (#1973, charge-network.sp): which Storm
// of the plan runs, which comes next, when chat says so, and the count of special robots per second.
// Times are unix seconds. Included by titan-mvm.sp and by tests/test-titan-mvm-network.sp.

#define NETSTORM_NOTICE_LONG 600     // seconds before the start of the first chat line
#define NETSTORM_NOTICE_SHORT 60     // and of the second
#define NETSTORM_EARLY 5             // it ended this much too early: cancelled, not a clock a little off

/** The Storm of the plan that runs at `now`, -1 for none. Its start is in, its end is not. */
stock int NetStorm_Running(const int[] starts, const int[] ends, int count, int now)
{
	for (int i = 0; i < count; i++)
	{
		if (starts[i] <= now && now < ends[i])
		{
			return i;
		}
	}
	return -1;
}

/** The first Storm of the plan that starts after `now`, -1 for none. */
stock int NetStorm_Next(const int[] starts, int count, int now)
{
	int next = -1;
	for (int i = 0; i < count; i++)
	{
		if (starts[i] > now && (next == -1 || starts[i] < starts[next]))
		{
			next = i;
		}
	}
	return next;
}

/** Which chat line is due `left` seconds before the start: 0 none, 1 the one of 10 min, 2 the one of 1 min. */
stock int NetStorm_Notice(int left)
{
	if (left <= 0 || left > NETSTORM_NOTICE_LONG)
	{
		return 0;
	}
	return left <= NETSTORM_NOTICE_SHORT ? 2 : 1;
}

/** Whole minutes for chat, rounded up: never "0 min". */
stock int NetStorm_Minutes(int seconds)
{
	return seconds <= 60 ? 1 : (seconds + 59) / 60;
}

/** "12:05" */
stock void NetStorm_Clock(int seconds, char[] out, int maxlen)
{
	int left = seconds < 0 ? 0 : seconds;
	FormatEx(out, maxlen, "%d:%02d", left / 60, left % 60);
}

/** A Storm that is gone at `now` did not run its time. */
stock bool NetStorm_IsCancelled(int endsAt, int now)
{
	return endsAt - now > NETSTORM_EARLY;
}

/** How much of the `window` seconds before `startsAt` a plugin loaded at `loadedAt` counted. */
stock int NetStorm_Counted(int startsAt, int loadedAt, int window)
{
	int counted = startsAt - loadedAt;
	if (counted < 0)
	{
		return 0;
	}
	return counted > window ? window : counted;
}

/** One more robot in second `at`; `stamps` and `counts` keep the last `size` seconds. */
stock void NetStorm_CountAdd(int[] stamps, int[] counts, int size, int at)
{
	int slot = at % size;
	if (stamps[slot] != at)
	{
		stamps[slot] = at;
		counts[slot] = 0;
	}
	counts[slot]++;
}

/** Robots counted from second `from` until before second `to`. */
stock int NetStorm_CountSum(const int[] stamps, const int[] counts, int size, int from, int to)
{
	int sum = 0;
	for (int i = 0; i < size; i++)
	{
		if (stamps[i] >= from && stamps[i] < to)
		{
			sum += counts[i];
		}
	}
	return sum;
}

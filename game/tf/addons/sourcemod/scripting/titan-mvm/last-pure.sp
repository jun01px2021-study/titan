// titan-mvm: the pure part of last-robot callouts (#883, ported from Renown's last_robots.inc,
// AGPL-3.0), no game state: when the last robots get outlines, how many, how long a defender
// waits to !spot again, which robots are nearest and what a marker says. Included before
// last.sp by titan-mvm.sp and by tests/test-titan-mvm-last.sp on its own. Needs <sourcemod>.

#define LAST_MARK_MAX 12          // most robots marked at once, whatever titan_mvm_last_max says
#define LAST_ANNOTATION_ID 88400  // !spot markers use 88400 to 88411 (one set per player)
#define LAST_CLASS_NORMAL (1 << 0) // a normal robot in TF2's wave icon flags

/** The last robots get outlines: a wave runs and it has 1 to `threshold` robots left. */
stock bool Last_ShouldMark(int threshold, bool running, int left)
{
	return running && threshold > 0 && left > 0 && left <= threshold;
}

/** How many of `alive` robots get a marker: at most `max`, never over LAST_MARK_MAX. */
stock int Last_MarkCount(int alive, int max)
{
	if (max > LAST_MARK_MAX)
	{
		max = LAST_MARK_MAX;
	}
	if (alive < 0 || max < 0)
	{
		return 0;
	}
	return alive < max ? alive : max;
}

/** Whole seconds a defender still waits before the next !spot (0 when it is ready). */
stock int Last_SpotWait(float readyAt, float now)
{
	if (readyAt <= now)
	{
		return 0;
	}
	return RoundToCeil(readyAt - now);
}

/**
 * Fills `order` with the indexes of the `max` smallest `distances` (nearest first) and returns
 * how many it filled. `order` must hold `max` items.
 */
stock int Last_Nearest(const float[] distances, int count, int[] order, int max)
{
	int filled = 0;
	while (filled < max && filled < count)
	{
		int best = -1;
		for (int index = 0; index < count; index++)
		{
			if (Last_Taken(order, filled, index))
			{
				continue;
			}
			if (best == -1 || distances[index] < distances[best])
			{
				best = index;
			}
		}
		if (best == -1)
		{
			break;
		}
		order[filled++] = best;
	}
	return filled;
}

stock bool Last_Taken(const int[] order, int filled, int index)
{
	for (int i = 0; i < filled; i++)
	{
		if (order[i] == index)
		{
			return true;
		}
	}
	return false;
}

/** What a !spot marker over a robot says. */
stock void Last_Label(bool giant, bool buster, char[] out, int maxlen)
{
	if (buster)
	{
		strcopy(out, maxlen, "Sentry Buster");
	}
	else if (giant)
	{
		strcopy(out, maxlen, "Giant robot");
	}
	else
	{
		strcopy(out, maxlen, "Robot");
	}
}

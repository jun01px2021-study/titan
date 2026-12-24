// titan-seasonal: the arithmetic of the server XP meter (#127): in which
// seasons it is on, how fast the server earns XP, what a full meter costs and
// how full it is. Included by titan-seasonal.sp after pure.sp, and by
// tests/test-titan-seasonal.sp. Needs <sourcemod> and pure.sp first.

#define XPMETER_RATE_MINUTES 15.0 // the XP rate is that of about the last this many minutes
#define XPMETER_MIN_WAIT 15       // fewest minutes between two wheels

/** `seasons` (the keys of g_sHolidayKeys with spaces between, any case, or "all") names a holiday that is on. */
bool XpMeter_SeasonOn(const char[] seasons, const bool holidays[Holiday_Count])
{
	char word[32];
	int at = 0;
	int next;
	do
	{
		next = BreakString(seasons[at], word, sizeof(word));
		at += next;
		if (StrEqual(word, "all", false))
		{
			return true;
		}
		for (int i = 0; i < view_as<int>(Holiday_Count); i++)
		{
			if (holidays[i] && StrEqual(word, g_sHolidayKeys[i], false))
			{
				return true;
			}
		}
	}
	while (next != -1);
	return false;
}

/**
 * The XP one player earns in a minute, after `players` earned `xp` in `minutes`.
 * `seen`: how many minutes `rate` is made of. The plain average of all of them
 * at first, later about that of the last XPMETER_RATE_MINUTES.
 */
float XpMeter_Rate(float rate, float seen, float xp, int players, float minutes)
{
	if (players <= 0 || minutes <= 0.0)
	{
		return rate;
	}
	float sample = xp / (float(players) * minutes);
	float window = seen + minutes;
	if (window > XPMETER_RATE_MINUTES)
	{
		window = XPMETER_RATE_MINUTES;
	}
	return minutes >= window ? sample : rate + (sample - rate) * minutes / window;
}

/** The XP a full meter costs now: what `players` earn in `minutes` at this rate, and never less than `least`. */
float XpMeter_Goal(float least, float rate, int players, float minutes)
{
	float goal = rate * float(players) * minutes;
	return goal > least ? goal : least;
}

/** How full the meter is (0.0 to 1.0) after `xp` more. A goal that grows takes nothing away. */
float XpMeter_Add(float share, float xp, float goal)
{
	if (xp <= 0.0 || goal <= 0.0)
	{
		return share;
	}
	share += xp / goal;
	return share > 1.0 ? 1.0 : share;
}

/** 0 to 100, and 100 only for a full meter. */
int XpMeter_Percent(float share)
{
	if (share >= 1.0)
	{
		return 100;
	}
	int percent = RoundToFloor(share * 100.0);
	return percent < 0 ? 0 : (percent > 99 ? 99 : percent);
}

/** Seconds until the next wheel may come; `lastAt` 0 = there was none. */
int XpMeter_WaitLeft(int lastAt, int now, int minutes)
{
	if (lastAt == 0)
	{
		return 0;
	}
	int left = lastAt + (minutes < XPMETER_MIN_WAIT ? XPMETER_MIN_WAIT : minutes) * 60 - now;
	return left > 0 ? left : 0;
}

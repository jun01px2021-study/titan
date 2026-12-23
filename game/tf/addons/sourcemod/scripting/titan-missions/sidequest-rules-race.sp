// titan-missions: the RED and BLU race rules (#941) with no game state: the
// zone races (hot zone, crate drop), the score units and the pickup and cart
// races (gold rush, duck hunt, intel heist, cart race). Needs
// sidequest-rules.sp first (the kind ids). Tested alone by
// tests/test-titan-missions-sidequests.sp and
// tests/test-titan-missions-sidequests-pickups.sp. Everything here is `stock`.

// Races (#941): RED and BLU both get the quest, each team keeps its own score.
// TFTeam_Red and TFTeam_Blue, for the test (it has no tf2.inc).
#define SQ_TEAM_RED 2
#define SQ_TEAM_BLU 3

/** A race kind: both teams get it at once and the better score wins. */
stock bool SideQuest_IsRaceKind(int kind)
{
	return (kind >= SQ_KIND_HOTZONE && kind <= SQ_KIND_CART) || kind == SQ_KIND_TARGET;
}

/** The quiz or a quick kind (#1588, #1370): the first player to answer or do it wins it for their team. */
stock bool SideQuest_IsAskKind(int kind)
{
	return kind >= SQ_KIND_QUIZ && kind <= SQ_KIND_REVERSE;
}

/** Race: the team that scores while `red` and `blu` stand in the zone, the only team in it; 0 when it is empty or contested. */
stock int SideQuest_RaceHolder(int red, int blu)
{
	if (red > 0 && blu == 0)
	{
		return SQ_TEAM_RED;
	}
	if (blu > 0 && red == 0)
	{
		return SQ_TEAM_BLU;
	}
	return 0;
}

/** Race: the team with more whole seconds (as the HUD shows them); 0 on a tie or when nobody scored. */
stock int SideQuest_RaceWinner(float red, float blu)
{
	int redSeconds = RoundToFloor(red);
	int bluSeconds = RoundToFloor(blu);
	if (redSeconds == bluSeconds)
	{
		return 0;
	}
	return redSeconds > bluSeconds ? SQ_TEAM_RED : SQ_TEAM_BLU;
}

/** Crate race: the team whose hold reached `goal` first, 0 while none has. */
stock int SideQuest_RaceFirstTo(float red, float blu, float goal)
{
	if (red >= goal && red >= blu)
	{
		return SQ_TEAM_RED;
	}
	return blu >= goal ? SQ_TEAM_BLU : 0;
}

/** Race: "RED 12 s / BLU 7 s" (whole seconds). */
stock void SideQuest_RaceScoreText(float red, float blu, char[] out, int maxlen)
{
	FormatEx(out, maxlen, "RED %d s / BLU %d s", RoundToFloor(red), RoundToFloor(blu));
}


// Pickup and cart races (#941 items 3, 4, 5, 7) and the PvP races of the
// one-team kinds (#1274): what a race score counts.
#define SQ_SCORE_SECONDS 0 // hotzone, crate, heist, capture: "RED 12 s / BLU 7 s"
#define SQ_SCORE_COUNT 1   // goldrush, ducks, destroy, crits, line: "RED 5 / BLU 3"
#define SQ_SCORE_PERCENT 2 // cart, escort, protect, defend, extract, ...: "RED 40 percent / BLU 0 percent"

/** Race: what `kind`'s score counts (SQ_SCORE_*). */
stock int SideQuest_RaceScoreUnit(int kind)
{
	switch (kind)
	{
		case SQ_KIND_GOLDRUSH, SQ_KIND_DUCKS, SQ_KIND_DESTROY, SQ_KIND_CRITS, SQ_KIND_LINE:
		{
			return SQ_SCORE_COUNT;
		}
		case SQ_KIND_CART, SQ_KIND_CAPTURE, SQ_KIND_ESCORT, SQ_KIND_PROTECT, SQ_KIND_DEFEND, SQ_KIND_EXTRACT, SQ_KIND_DEFUSE, SQ_KIND_SUPPLY, SQ_KIND_MEDIC, SQ_KIND_LASTSTAND, SQ_KIND_FORT:
		{
			return SQ_SCORE_PERCENT;
		}
	}
	return SQ_SCORE_SECONDS;
}

/** Race: both scores in `unit` (SQ_SCORE_*), whole numbers as the HUD shows them. */
stock void SideQuest_RaceScoreTextAs(float red, float blu, int unit, char[] out, int maxlen)
{
	if (unit == SQ_SCORE_COUNT)
	{
		FormatEx(out, maxlen, "RED %d / BLU %d", RoundToFloor(red), RoundToFloor(blu));
	}
	else if (unit == SQ_SCORE_PERCENT)
	{
		// Never a "%": annotations, the side panel and hint text read "%...%"
		// as a key bind and show "< NOT BOUND >" (#1283). The full-width "％"
		// draws as a percent sign (#1307).
		FormatEx(out, maxlen, "RED %d％ / BLU %d％", RoundToFloor(red), RoundToFloor(blu));
	}
	else
	{
		SideQuest_RaceScoreText(red, blu, out, maxlen);
	}
}

/** Pickups out at once: `base` and one more per `perHumans` humans, 1 to `most`. */
stock int SideQuest_PickupCount(int humans, int base, int perHumans, int most)
{
	int count = base + (perHumans > 0 && humans > 0 ? humans / perHumans : 0);
	if (count > most)
	{
		count = most;
	}
	return count < 1 ? 1 : count;
}

/** Is `who` (feet) within `radius` of `at` on the ground and `height` above or below it? */
stock bool SideQuest_InReach(const float who[3], const float at[3], float radius, float height)
{
	float dz = who[2] - at[2];
	if (dz < -height || dz > height)
	{
		return false;
	}
	float dx = who[0] - at[0];
	float dy = who[1] - at[1];
	return dx * dx + dy * dy <= radius * radius;
}

/**
 * Pickup races (gold rush, duck hunt): is it over, and who won? `left` is
 * what is still out (-1: they come back, only the clock ends it). Over when
 * the clock ran out, nothing is left, or the lead is more than what is left.
 * Returns the winning team, 0 while it runs, -1 on a tie (or no score).
 */
stock int SideQuest_CountRaceEnd(int red, int blu, int left, bool timeUp)
{
	int lead = red > blu ? red - blu : blu - red;
	bool over = timeUp || left == 0 || (left > 0 && lead > left);
	if (!over)
	{
		return 0;
	}
	if (red == blu)
	{
		return -1;
	}
	return red > blu ? SQ_TEAM_RED : SQ_TEAM_BLU;
}

/** Cart race: speed for `pushers` (1, 1.5, 1.83 for 3 or more; 0 for nobody), as a payload. */
stock float SideQuest_CartRate(int pushers)
{
	float rate = 0.0;
	for (int i = 1; i <= pushers && i <= 3; i++)
	{
		rate += 1.0 / float(i);
	}
	return rate;
}

/**
 * Cart race: where the cart is after `elapsed` seconds, from `t` (-1 BLU's
 * goal, 0 the start, 1 RED's goal). RED pushers move it to RED's goal, BLU
 * pushers to BLU's; contested or empty it stands (no roll back). One pusher
 * takes `legSeconds` from the start to a goal.
 */
stock float SideQuest_CartStep(float t, int red, int blu, float legSeconds, float elapsed)
{
	if ((red > 0) == (blu > 0) || legSeconds <= 0.0)
	{
		return t;
	}
	float step = SideQuest_CartRate(red > 0 ? red : blu) * elapsed / legSeconds;
	t += red > 0 ? step : -step;
	if (t > 1.0)
	{
		return 1.0;
	}
	return t < -1.0 ? -1.0 : t;
}

/** Cart race: the team whose goal the cart reached, else 0. */
stock int SideQuest_CartWinner(float t)
{
	if (t >= 1.0)
	{
		return SQ_TEAM_RED;
	}
	return t <= -1.0 ? SQ_TEAM_BLU : 0;
}

/** Length of a path of `count` points. */
stock float SideQuest_PathLength(const float path[][3], int count)
{
	float length = 0.0;
	for (int i = 1; i < count; i++)
	{
		length += GetVectorDistance(path[i - 1], path[i]);
	}
	return length;
}

/**
 * The point `along` units down a path of `count` points (clamped to its ends)
 * into `out`. Returns the segment it is on (its first point), -1 for no path.
 */
stock int SideQuest_PathPoint(const float path[][3], int count, float along, float out[3])
{
	if (count < 1)
	{
		return -1;
	}
	for (int i = 1; i < count; i++)
	{
		float part = GetVectorDistance(path[i - 1], path[i]);
		if (along <= part && part > 0.0)
		{
			float f = along < 0.0 ? 0.0 : along / part;
			for (int axis = 0; axis < 3; axis++)
			{
				out[axis] = path[i - 1][axis] + (path[i][axis] - path[i - 1][axis]) * f;
			}
			return i - 1;
		}
		along -= part;
	}
	out[0] = path[count - 1][0];
	out[1] = path[count - 1][1];
	out[2] = path[count - 1][2];
	return count > 1 ? count - 2 : 0;
}

/** The index of the value closest to `ideal` (-1 when `count` is 0). */
stock int SideQuest_ClosestTo(const float[] values, int count, float ideal)
{
	int best = -1;
	float bestGap = 0.0;
	for (int i = 0; i < count; i++)
	{
		float gap = FloatAbs(values[i] - ideal);
		if (best == -1 || gap < bestGap)
		{
			best = i;
			bestGap = gap;
		}
	}
	return best;
}

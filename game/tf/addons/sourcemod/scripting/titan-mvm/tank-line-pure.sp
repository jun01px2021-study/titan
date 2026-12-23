// titan-mvm: the pure part of the chat line for new tanks (#1694): which tanks share a line, when
// it is due, the number of a tank and the words. Everything here is `stock`. Included before
// tank-line.sp by titan-mvm.sp and by tests/test-titan-mvm-tank-line.sp. Needs <sourcemod> and
// <titan/common/number>.

/** Seconds from a tank's spawn to its line: the scaling (scale-x1000.sp) is done by then. */
#define TANK_LINE_DELAY 1.1
/** A tank this old has its final health (a bit under the delay: timers may fire early). */
#define TANK_LINE_SETTLED 1.0
/** Tanks that keep spawning hold the line back this long at most. */
#define TANK_LINE_MOST 3.0

/** Has a tank that spawned at `spawned` its final health `now`? */
stock bool TankLine_Settled(float spawned, float now)
{
	return now - spawned >= TANK_LINE_SETTLED;
}

/** Must the line wait for a tank that just spawned? `oldest` and `newest`: spawn times of the tanks not said yet. */
stock bool TankLine_Waits(float oldest, float newest, float now)
{
	return !TankLine_Settled(newest, now) && now - oldest < TANK_LINE_MOST;
}

/** The health a tank came with: what it has now, or its maximum once it was hit. */
stock int TankLine_Number(int health, int most)
{
	return health > most ? health : most;
}

/** One more tank with `number` health on the line. */
stock void TankLine_Add(int number, int &count, int &low, int &high)
{
	if (count == 0 || number < low)
	{
		low = number;
	}
	if (count == 0 || number > high)
	{
		high = number;
	}
	count++;
}

/** "Tank" or "2 Tanks". */
stock void TankLine_Name(int count, char[] out, int maxlen)
{
	if (count == 1)
	{
		strcopy(out, maxlen, "Tank");
		return;
	}
	FormatEx(out, maxlen, "%d Tanks", count);
}

/**
 * "85,000 health", "85,000 health each", for two that differ "60,000 and 85,000 health", for more
 * "60,000 to 85,000 health each". `unit`: "health" in chat, "HP" in the HUD.
 */
stock void TankLine_Health(int count, int low, int high, const char[] unit, char[] out, int maxlen)
{
	char least[16];
	char most[16];
	Titan_FormatNumber(low, least, sizeof(least));
	Titan_FormatNumber(high, most, sizeof(most));
	if (low == high)
	{
		FormatEx(out, maxlen, "%s %s%s", most, unit, count == 1 ? "" : " each");
	}
	else if (count == 2)
	{
		FormatEx(out, maxlen, "%s and %s %s", least, most, unit);
	}
	else
	{
		FormatEx(out, maxlen, "%s to %s %s each", least, most, unit);
	}
}

/** The chat line, "Tank incoming: 85,000 health", its first words in `color`. */
stock void TankLine_Chat(int count, int low, int high, const char[] color, const char[] reset, char[] out, int maxlen)
{
	char name[24];
	char health[64];
	TankLine_Name(count, name, sizeof(name));
	TankLine_Health(count, low, high, "health", health, sizeof(health));
	FormatEx(out, maxlen, "%s%s incoming%s: %s", color, name, reset, health);
}

/** The HUD text, "Tank Inbound: 85,000 HP". */
stock void TankLine_Hud(int count, int low, int high, char[] out, int maxlen)
{
	char name[24];
	char health[64];
	TankLine_Name(count, name, sizeof(name));
	TankLine_Health(count, low, high, "HP", health, sizeof(health));
	FormatEx(out, maxlen, "%s Inbound: %s", name, health);
}

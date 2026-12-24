// titan-mvm: the pure part of the tank watch (#1853), no game state: which tank counts as stuck,
// off its path or falling, which one is left alone, how fast its health goes, and the chat line.
// Included before tank-stuck.sp by titan-mvm.sp and by tests/test-titan-mvm-tank-stuck.sp on its
// own. Needs <sourcemod>. A "look" is one second.

#define TANKSTUCK_WINDOW 10      // looks in which a tank has to get somewhere
#define TANKSTUCK_PATIENT 6      // windows it may stand when a door, a brush or another tank is in its way
#define TANKSTUCK_SHARE 0.1      // of the way its speed gives: less than this is standing
#define TANKSTUCK_FAST 500.0     // a faster tank is held to this speed: it needs seconds to get going
#define TANKSTUCK_SIDE 600.0     // this far beside its path it has left it
#define TANKSTUCK_BELOW 160.0    // this far below its path, and below the floor there, it has left it
#define TANKSTUCK_OFF_LOOKS 5    // looks in a row off its path
#define TANKSTUCK_FALL 300.0     // units it drops in one look when it falls
#define TANKSTUCK_FALL_LOOKS 3   // looks in a row: some maps drop a tank from the air to its path
#define TANKSTUCK_END 120.0      // this close to the end of its path it deploys its bomb
#define TANKSTUCK_DRAIN 12       // looks until its health is gone
#define TANKSTUCK_FINE_LOOKS 3   // looks in a row it drives well again before the drain stops

#define TANKSTUCK_NONE 0
#define TANKSTUCK_STILL 1
#define TANKSTUCK_OFF 2
#define TANKSTUCK_FELL 3
#define TANKSTUCK_OUT 4          // out of the world: gone at once

/** A tank that stands on purpose: switched off, stopped by the map or mission, carried, or deploying its bomb. */
stock bool TankStuck_Held(bool enabled, float speed, bool carried, bool deploying)
{
	return !enabled || speed <= 0.0 || carried || deploying;
}

/** The way a tank of this speed should make in `looks` looks. */
stock float TankStuck_Way(float speed, int looks)
{
	return (speed < TANKSTUCK_FAST ? speed : TANKSTUCK_FAST) * float(looks);
}

/** `moved`: how far it got from where it was; `way`: what its speed gives. A slow tank moves too. */
stock bool TankStuck_Moves(float moved, float way)
{
	return moved >= way * TANKSTUCK_SHARE;
}

/** Stands too long. `windows`: windows in a row it got nowhere; `blocked`: something that can go away was in its way in one of them. */
stock bool TankStuck_Stands(int windows, bool blocked)
{
	return windows >= (blocked ? TANKSTUCK_PATIENT : 1);
}

/** `drop`: units it went down in one look. On a slope a tank goes down less than its speed. */
stock bool TankStuck_Falls(float drop, float speed)
{
	return drop >= TANKSTUCK_FALL && drop > speed;
}

/** How close a tank at the end of its path has to be: a fast one rolls on a little. */
stock float TankStuck_EndReach(float speed)
{
	float roll = (speed < TANKSTUCK_FAST ? speed : TANKSTUCK_FAST) * 0.5;
	return roll > TANKSTUCK_END ? roll : TANKSTUCK_END;
}

/** The point of the path piece a-b next to `at`, seen from above; returns how far beside it `at` is. */
stock float TankStuck_Beside(const float at[3], const float a[3], const float b[3], float near[3])
{
	float x = b[0] - a[0];
	float y = b[1] - a[1];
	float length = x * x + y * y;
	float part = length > 0.0 ? ((at[0] - a[0]) * x + (at[1] - a[1]) * y) / length : 0.0;
	if (part < 0.0)
	{
		part = 0.0;
	}
	if (part > 1.0)
	{
		part = 1.0;
	}
	for (int i = 0; i < 3; i++)
	{
		near[i] = a[i] + (b[i] - a[i]) * part;
	}
	x = at[0] - near[0];
	y = at[1] - near[1];
	return SquareRoot(x * x + y * y);
}

/** Below its path. `floor`: the ground under that point of the path, in a dip it is lower than the path. */
stock bool TankStuck_Below(float height, float path, float floor)
{
	return height < (path < floor ? path : floor) - TANKSTUCK_BELOW;
}

/** Why the tank has to go, TANKSTUCK_NONE when it is fine. `falls` and `off`: looks in a row. */
stock int TankStuck_Reason(bool out, int falls, int off, int windows, bool blocked)
{
	if (out)
	{
		return TANKSTUCK_OUT;
	}
	if (falls >= TANKSTUCK_FALL_LOOKS)
	{
		return TANKSTUCK_FELL;
	}
	if (off >= TANKSTUCK_OFF_LOOKS)
	{
		return TANKSTUCK_OFF;
	}
	return TankStuck_Stands(windows, blocked) ? TANKSTUCK_STILL : TANKSTUCK_NONE;
}

/** The most health a tank has `looks` looks into the drain, from `start`. Never under 1: the kill is its own step. */
stock int TankStuck_Left(int start, int looks)
{
	if (looks >= TANKSTUCK_DRAIN)
	{
		return 1;
	}
	int left = RoundToFloor(float(start) / float(TANKSTUCK_DRAIN) * float(TANKSTUCK_DRAIN - looks));
	return left > 1 ? left : 1;
}

/** A tank that drives well again keeps the health it has left, once: a second time it goes. */
stock bool TankStuck_Spared(int fine, bool before)
{
	return !before && fine >= TANKSTUCK_FINE_LOOKS;
}

stock void TankStuck_Why(int reason, char[] out, int maxlen)
{
	switch (reason)
	{
		case TANKSTUCK_STILL: strcopy(out, maxlen, "not moving");
		case TANKSTUCK_OFF: strcopy(out, maxlen, "off its path");
		case TANKSTUCK_FELL: strcopy(out, maxlen, "falling");
		case TANKSTUCK_OUT: strcopy(out, maxlen, "out of the map");
		default: strcopy(out, maxlen, "fine");
	}
}

/** The chat line for `count` tanks, "A Tank left its path. Its health runs out in 12 seconds.". `reason`: of them all, or TANKSTUCK_STILL. */
stock void TankStuck_Chat(int count, int reason, const char[] color, const char[] reset, char[] out, int maxlen)
{
	char name[24] = "A Tank";
	if (count != 1)
	{
		FormatEx(name, sizeof(name), "%d Tanks", count);
	}
	char what[40];
	switch (reason)
	{
		case TANKSTUCK_OUT: strcopy(what, sizeof(what), "fell out of the map and");
		case TANKSTUCK_OFF, TANKSTUCK_FELL: strcopy(what, sizeof(what), count == 1 ? "left its path" : "left their path");
		default: strcopy(what, sizeof(what), count == 1 ? "is stuck" : "are stuck");
	}
	if (reason == TANKSTUCK_OUT)
	{
		FormatEx(out, maxlen, "%s%s%s %s %s gone.", color, name, reset, what, count == 1 ? "is" : "are");
		return;
	}
	FormatEx(out, maxlen, "%s%s%s %s. %s health runs out in %d seconds.", color, name, reset, what, count == 1 ? "Its" : "Their", TANKSTUCK_DRAIN);
}

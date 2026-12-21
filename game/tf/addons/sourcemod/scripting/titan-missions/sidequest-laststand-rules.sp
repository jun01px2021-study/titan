// titan-missions: the last stand side quest's rules (#1187), with no game
// state. Tested alone by tests/test-titan-missions-sq-laststand.sp. Everything
// here is `stock`: the plugin and the test each use their own part.

/** Idle (AFK): no input since `activeAt` for `limit` seconds, or never seen (0). */
stock bool SideQuest_LastStandIdle(float now, float activeAt, float limit)
{
	return activeAt <= 0.0 || now - activeAt >= limit;
}

/** May this player be marked? Alive, not AFK and outside every spawn room. */
stock bool SideQuest_LastStandPickable(bool alive, bool idle, bool inSpawn)
{
	return alive && !idle && !inSpawn;
}

/** One of `count` candidates by `roll` (any sign), 0 when there are none. */
stock int SideQuest_LastStandPick(const int[] candidates, int count, int roll)
{
	if (count <= 0)
	{
		return 0;
	}
	return candidates[(roll < 0 ? -roll : roll) % count];
}

/** -1 when the marked player died (or is down), 1 when the clock ran out with them alive, else 0. */
stock int SideQuest_LastStandResult(bool alive, bool died, bool timeUp)
{
	if (died || !alive)
	{
		return -1;
	}
	return timeUp ? 1 : 0;
}

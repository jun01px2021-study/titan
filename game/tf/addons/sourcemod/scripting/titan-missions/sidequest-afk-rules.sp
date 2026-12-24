// titan-missions: who may hold a role in a team contract (King, target, the
// WANTED player, the marked player of a last stand, a briefcase carrier) and
// when a contract stops because a team is AFK (#1957), with no game state.
// Tested alone by tests/test-titan-missions-sq-afk.sp. Everything here is
// `stock`: the plugin and the test each use their own part. Needs
// sidequest-rules-race.sp (the team numbers).

#define SQ_ROLE_IDLE 30.0 // no input this long: others go first, and a last stand never marks them
#define SQ_ROLE_HURT 10.0 // a holder hurt this recently keeps the role, AFK or not

#define SQ_ROLE_NEVER 0 // AFK or a bot: no role
#define SQ_ROLE_QUIET 1 // not AFK, but no input for SQ_ROLE_IDLE seconds
#define SQ_ROLE_READY 2 // playing now

/** SideQuest_Finish: called off, nobody is paid and nobody lost. */
#define SQ_RESULT_OFF -2

/** SQ_ROLE_* of a human. */
stock int SideQuest_RoleRank(bool afk, bool idle)
{
	if (afk)
	{
		return SQ_ROLE_NEVER;
	}
	return idle ? SQ_ROLE_QUIET : SQ_ROLE_READY;
}

/** One of the best ranked of `count` players by `roll` (any sign); 0 when nobody may hold a role. */
stock int SideQuest_RolePick(const int[] clients, const int[] ranks, int count, int roll)
{
	int best = SQ_ROLE_NEVER;
	int ties = 0;
	for (int i = 0; i < count; i++)
	{
		if (ranks[i] > best)
		{
			best = ranks[i];
			ties = 0;
		}
		if (best != SQ_ROLE_NEVER && ranks[i] == best)
		{
			ties++;
		}
	}
	if (ties == 0)
	{
		return 0;
	}
	int take = (roll < 0 ? -roll : roll) % ties;
	for (int i = 0; i < count; i++)
	{
		if (ranks[i] == best && take-- == 0)
		{
			return clients[i];
		}
	}
	return 0;
}

/** Took damage in the last SQ_ROLE_HURT seconds (`hurtAt` 0: never; one after `now` is from the last map). */
stock bool SideQuest_RoleHurt(float now, float hurtAt)
{
	return hurtAt > 0.0 && hurtAt <= now && now - hurtAt < SQ_ROLE_HURT;
}

/** Must the holder of a role give it up? AFK, and not to dodge a fight. */
stock bool SideQuest_RoleLeaves(bool afk, bool hurt)
{
	return afk && !hurt;
}

/** Players, all of them AFK. An empty team is not: that one has its own rules. */
stock bool SideQuest_TeamAfk(int active, int afk)
{
	return active == 0 && afk > 0;
}

/**
 * The team whose AFK players stop a contract, 1 for both teams together, 0
 * for none. A race needs both teams, a co-op contract anyone, the others `team`.
 */
stock int SideQuest_AfkStops(bool race, bool coop, int team, const int active[4], const int afk[4])
{
	if (coop)
	{
		return SideQuest_TeamAfk(active[SQ_TEAM_RED] + active[SQ_TEAM_BLU], afk[SQ_TEAM_RED] + afk[SQ_TEAM_BLU]) ? 1 : 0;
	}
	for (int side = SQ_TEAM_RED; side <= SQ_TEAM_BLU; side++)
	{
		if ((race || side == team) && SideQuest_TeamAfk(active[side], afk[side]))
		{
			return side;
		}
	}
	return 0;
}

// titan-seasonal: the pure parts of the bosses, no game state: the boss of the season (#534) and the
// reward of a kill (#1926). TF2 sends
// `halloween_boss_killed` once for every player who hurt the boss, all in the tick it dies, so a
// kill by three players came in three times and was paid three times. Included by titan-seasonal.sp
// before boss.sp and by tests/test-titan-seasonal.sp. Needs <sourcemod>.

/** The places of the two bosses in g_sBosses (boss.sp). */
#define BOSS_MONOCULUS 0
#define BOSS_MERASMUS 1

/**
 * Which boss comes: the one staff picked for the season (`seasonal.boss` of the bootstrap). Without
 * a pick, or with one this plugin does not know, it is `random`.
 */
stock int Boss_Choice(const char[] pick, int random)
{
	if (StrEqual(pick, "monoculus"))
	{
		return BOSS_MONOCULUS;
	}
	return StrEqual(pick, "merasmus") ? BOSS_MERASMUS : random;
}

/**
 * Whether an event is a kill that was not paid yet. `fresh`: a boss of its kind without health that
 * was not paid; `paid`: one that was paid is still on the map (its death takes a while). With
 * neither, the kind counts once in a tick.
 */
stock bool BossReward_IsNew(bool fresh, bool paid, int tick, int paidTick)
{
	return fresh || (!paid && tick != paidTick);
}

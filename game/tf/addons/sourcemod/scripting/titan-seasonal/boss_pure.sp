// titan-seasonal: the pure part of the boss reward (#1926), no game state. TF2 sends
// `halloween_boss_killed` once for every player who hurt the boss, all in the tick it dies, so a
// kill by three players came in three times and was paid three times. Included by titan-seasonal.sp
// before boss.sp and by tests/test-titan-seasonal.sp. Needs <sourcemod>.

/**
 * Whether an event is a kill that was not paid yet. `fresh`: a boss of its kind without health that
 * was not paid; `paid`: one that was paid is still on the map (its death takes a while). With
 * neither, the kind counts once in a tick.
 */
stock bool BossReward_IsNew(bool fresh, bool paid, int tick, int paidTick)
{
	return fresh || (!paid && tick != paidTick);
}

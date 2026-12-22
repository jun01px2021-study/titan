// Letting go of a weapon found in the fight (titantf/titan#1468): the pure
// rules of titan/letgo. No game state here; tests in
// tests/test-titan-robotweapons.sp.
#if defined _titan_letgo_rules_included
 #endinput
#endif
#define _titan_letgo_rules_included

/** The player who dropped a weapon takes it again only this long after, and once this far (units) out of its reach. */
#define TITAN_LETGO_SECONDS 1.0
#define TITAN_LETGO_STEP    24.0

/** Pure rule: the player who dropped it may take it again (`distance` to it, `reach` of a pickup). */
stock bool TitanLetGo_IsAway(float since, float distance, float reach)
{
	return since >= TITAN_LETGO_SECONDS && distance > reach + TITAN_LETGO_STEP;
}

/** Pure rule: what is left of `now` when it may be at most `most` (-1 in either: no such clip, no limit). */
stock int TitanAmmo_AtMost(int now, int most)
{
	return most >= 0 && now > most ? most : now;
}

// titan-mvm auto-upgrade: how much of a batch is done at once (titantf/titan#2287). Used by autoupgrade-spend.sp.
// Pure, tested by tests/test-titan-mvm-autoupgrade.sp.
//
// TF2 sends the player messages for each upgrade it is asked for, also for one it turns down, and what waits for one
// player may not be over 4000 bytes: the log had "unreliabledata buffer overflow" after 16 to 24 buys in one tick. So
// a batch asks for AUTO_MAX_TRIES at a time, bought or turned down, and goes on AUTO_TICK seconds later.

#define AUTO_MAX_TRIES 10
#define AUTO_TICK 0.5

/** True when the batch has to go on later. The charges of one canteen stay together: a filled one is left alone. */
bool AutoTries_Full(int tries, bool canteen, int levels)
{
	return tries >= AUTO_MAX_TRIES && !(canteen && levels > 0);
}

/**
 * True when more cash may change TF2's no: it asked more than the list says. With twice the price in hand it was not
 * about the cash, so the upgrade is not asked for again at each pickup.
 */
bool AutoTries_CashMayHelp(int cash, int cost)
{
	return cash < cost * 2;
}

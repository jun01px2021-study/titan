// titan-players: when a seasonal website page is offered (pages.sp). No game
// calls here: tests/test-titan-players.sp runs it.

/**
 * True while `today` (month * 100 + day, UTC) is between `from` and `to`, both
 * included. A season may run into the new year. 0 and 0: all year.
 */
bool Pages_InSeason(int from, int to, int today)
{
	if (from == 0 && to == 0)
	{
		return true;
	}
	return from <= to ? (today >= from && today <= to) : (today >= from || today <= to);
}

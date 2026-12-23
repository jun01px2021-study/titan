// titan-law: who counts for a New Year midnight, the pure part of newyear.sp
// (#1684). Included by titan-law.sp and tests/test-titan-seasonal.sp.

#define NYLAW_JOIN    240 // seconds after midnight a player may still come in
#define NYLAW_SEND    600 // and until when it is sent
#define NYLAW_LOOKS   2

/**
 * One look at `userid` in a slot, `since` seconds after midnight; `ready`: the
 * contract is loaded. Returns true when it is to be sent now, once for a userid.
 * `owner` starts at 0 for every midnight.
 */
bool NewYearLaw_Step(int userid, int since, bool ready, int &owner, int &looks)
{
	if (owner == -userid)
	{
		return false; // sent
	}
	if (owner != userid)
	{
		if (since > NYLAW_JOIN)
		{
			return false; // came too late
		}
		owner = userid;
		looks = 0;
	}
	looks = ready ? looks + 1 : 0;
	if (looks < NYLAW_LOOKS)
	{
		return false;
	}
	owner = -userid;
	return true;
}

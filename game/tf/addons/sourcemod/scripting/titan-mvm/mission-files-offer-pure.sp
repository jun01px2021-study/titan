// titan-mvm: one line of the list of missions players switched to (mission-files-offer.sp, #1690). Pure part,
// used by tests/test-titan-mvm-offer.sp on its own. Needs <sourcemod>.

/** A mission somebody switched to here goes in the download list of its map for this many days. */
#define OFFER_DAYS 14

/** "<unix time> <mission>": false for a broken line, one of the future or one older than OFFER_DAYS. */
bool Offer_Parse(const char[] line, int now, int &at, char[] mission, int maxlen)
{
	char time[16];
	mission[0] = '\0';
	int next = BreakString(line, time, sizeof(time));
	if (next == -1)
	{
		return false;
	}
	at = StringToInt(time);
	if (at <= 0 || at > now || now - at >= OFFER_DAYS * 86400)
	{
		return false;
	}
	strcopy(mission, maxlen, line[next]);
	TrimString(mission);
	return mission[0] != '\0';
}

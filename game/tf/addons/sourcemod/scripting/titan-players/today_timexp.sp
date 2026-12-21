// titan-players: the daily Time Played XP cap line of the !today menu (#199).
// The API caps base "Time Played" XP per player and UTC day across all
// servers (LIMITS.maxTimeXpPerDay) and returns `timeXp {cap, earned,
// remaining, resetsAt}` in GET /players/:id/today.

/** Appends the daily Time Played XP cap line (`timeXp`; absent on older APIs). */
void Today_TimeXpLine(JSONObject feed, char[] text, int maxlen)
{
	JSONObject timeXp = feed != null && feed.HasKey("timeXp") ? view_as<JSONObject>(feed.Get("timeXp")) : null;
	if (timeXp == null)
	{
		return;
	}
	char earned[16], cap[16];
	Titan_FormatNumber(timeXp.GetInt("earned"), earned, sizeof(earned));
	Titan_FormatNumber(timeXp.GetInt("cap"), cap, sizeof(cap));
	if (timeXp.GetInt("remaining") > 0)
	{
		Format(text, maxlen, "%s\n  Time XP today: %s/%s", text, earned, cap);
	}
	else
	{
		char left[32];
		Titan_DurationToString(timeXp.GetInt("resetsAt") - GetTime(), left, sizeof(left));
		Format(text, maxlen, "%s\n  Time XP cap reached (%s/%s, resets in %s)", text, earned, cap, left);
	}
	delete timeXp;
}

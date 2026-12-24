// titan-players: the words of the guild invites in game (#718). No game calls
// here, so tests/players-invites.sp can include it.

#define INVITE_TAG_LEN 8
#define INVITE_NAME_LEN 64
/** Room for "[TAG] Name". */
#define INVITE_LABEL_LEN 76

/** How a guild is written in chat and menus: "[TAG] Name". */
stock void Invites_Label(char[] out, int maxlen, const char[] tag, const char[] name)
{
	FormatEx(out, maxlen, "[%s] %s", tag, name);
}

/** An invite ends at `expiresAt` (Unix seconds, from the website). */
stock bool Invites_HasLapsed(int expiresAt, int now)
{
	return expiresAt <= now;
}

/** "13 days", "1 day", "5 hours", "1 hour" or "less than an hour", rounded down. */
stock void Invites_TimeLeft(char[] out, int maxlen, int seconds)
{
	int hours = seconds / 3600;
	if (hours < 1)
	{
		strcopy(out, maxlen, "less than an hour");
	}
	else if (hours < 24)
	{
		FormatEx(out, maxlen, "%d %s", hours, hours == 1 ? "hour" : "hours");
	}
	else
	{
		FormatEx(out, maxlen, "%d %s", hours / 24, hours / 24 == 1 ? "day" : "days");
	}
}

/**
 * The line about an invite that is no longer open and was not answered here.
 * Only the lapse is known for sure: the website removes an answered invite and
 * a withdrawn one in the same way.
 */
stock void Invites_EndText(char[] out, int maxlen, const char[] label, bool lapsed)
{
	FormatEx(out, maxlen, "The guild invite from %s %s.", label, lapsed ? "has lapsed" : "was answered or withdrawn");
}

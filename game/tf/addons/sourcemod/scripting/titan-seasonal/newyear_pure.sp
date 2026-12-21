// titan-seasonal: the pure part of the New Year event (titantf/titan#1243),
// ported from the portfolio room's live mode (new-year.ts): midnight comes
// round the world one time zone at a time, 27 of them, from Kiritimati
// (UTC+14) at 10:00 UTC on 31 December to Baker Island (UTC-12) at 12:00 UTC
// on 1 January, each with a few big cities. Unix seconds and UTC only: the
// server's own time zone never matters. Included by titan-seasonal.sp and by
// tests/test-titan-seasonal.sp (`bun run game:test:sm`). Needs <sourcemod> first.

#define NY_FIRST_ZONE    14   // hours ahead of UTC of the first midnight
#define NY_LAST_ZONE     -12  // and of the last
#define NY_ZONES         27
#define NY_COUNT         10   // the countdown before midnight, in seconds
#define NY_HEADS_UP      60   // word of it goes round this long before
#define NY_CELEBRATE     30   // fireworks for this long after midnight
#define NY_LINGER        45   // the sky clock stays up this long after midnight
#define NY_LOOKAHEAD     7200 // a midnight further off than this is not "next"

/** Who is at midnight, by whole hours ahead of UTC (14 down to -12), as the clocks stand at the turn of the year. */
static const char g_sNYPlaces[NY_ZONES][] =
{
	"Kiritimati",
	"Auckland|Samoa",
	"Fiji",
	"Sydney|Melbourne",
	"Brisbane|Guam",
	"Tokyo|Seoul",
	"Singapore|Hong Kong|Perth",
	"Bangkok|Jakarta",
	"Dhaka|Bishkek",
	"Karachi|Tashkent|the Maldives",
	"Dubai|Mauritius",
	"Istanbul|Nairobi|Moscow",
	"Cairo|Athens|Johannesburg",
	"Paris|Berlin|Lagos",
	"London|Lisbon|Accra",
	"the Azores|Cape Verde",
	"Nuuk",
	"São Paulo|Buenos Aires",
	"Halifax|Caracas",
	"New York|Toronto|Lima",
	"Chicago|Mexico City",
	"Denver|Calgary",
	"Los Angeles|Vancouver",
	"Anchorage",
	"Honolulu|Tahiti",
	"Pago Pago",
	"Baker Island"
};

/** Days since 1970-01-01 of a civil date (proleptic Gregorian). */
int NY_DaysFromCivil(int year, int month, int day)
{
	if (month <= 2)
	{
		year--;
	}
	int era = (year >= 0 ? year : year - 399) / 400;
	int yoe = year - era * 400;
	int doy = (153 * (month > 2 ? month - 3 : month + 9) + 2) / 5 + day - 1;
	int doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
	return era * 146097 + doe - 719468;
}

/** The civil date of a day count since 1970-01-01 (0 or more). */
void NY_CivilFromDays(int days, int &year, int &month, int &day)
{
	int z = days + 719468;
	int era = z / 146097;
	int doe = z - era * 146097;
	int yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
	int doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
	int mp = (5 * doy + 2) / 153;
	day = doy - (153 * mp + 2) / 5 + 1;
	month = mp < 10 ? mp + 3 : mp - 9;
	year = yoe + era * 400 + (month <= 2 ? 1 : 0);
}

/** The UTC year of a unix time. */
int NY_YearOf(int unix)
{
	int year, month, day;
	NY_CivilFromDays(unix / 86400, year, month, day);
	return year;
}

/** The year the next fireworks see in: the one coming, or the one that has just begun (portfolio yearNear). */
int NY_YearNear(int unix)
{
	int year, month, day;
	NY_CivilFromDays(unix / 86400, year, month, day);
	return month >= 7 ? year + 1 : year;
}

/**
 * The midnight to play or to wait for at `now`: the first, in order round the
 * world, that is not more than `after` seconds gone. False when the turn of
 * the year is more than NY_LOOKAHEAD away. `at` is when (unix), `hours` its
 * zone (hours ahead of UTC), `year` the year it turns.
 */
bool NY_NextMidnight(int now, int &at, int &hours, int &year, int after = NY_LINGER)
{
	int current = NY_YearOf(now);
	for (int turn = current; turn <= current + 1; turn++)
	{
		int base = NY_DaysFromCivil(turn, 1, 1) * 86400;
		for (int zone = NY_FIRST_ZONE; zone >= NY_LAST_ZONE; zone--)
		{
			int when = base - zone * 3600;
			if (when + after > now)
			{
				if (when - now > NY_LOOKAHEAD)
				{
					return false;
				}
				at = when;
				hours = zone;
				year = turn;
				return true;
			}
		}
	}
	return false;
}

/** A zone's places, `|` separated ("Tokyo|Seoul"); empty for an hour outside 14..-12. */
static void NY_RawPlaces(int hours, char[] out, int maxlen)
{
	if (hours > NY_FIRST_ZONE || hours < NY_LAST_ZONE)
	{
		out[0] = '\0';
		return;
	}
	strcopy(out, maxlen, g_sNYPlaces[NY_FIRST_ZONE - hours]);
}

/** The first big city of a zone ("Tokyo"). */
void NY_FirstPlace(int hours, char[] out, int maxlen)
{
	NY_RawPlaces(hours, out, maxlen);
	int bar = FindCharInString(out, '|');
	if (bar != -1)
	{
		out[bar] = '\0';
	}
}

/** Every place of a zone, "a", "a and b", "a, b and c" (portfolio `listed`). */
void NY_Places(int hours, char[] out, int maxlen)
{
	char raw[96];
	NY_RawPlaces(hours, raw, sizeof(raw));
	char names[4][40];
	int count = ExplodeString(raw, "|", names, sizeof(names), sizeof(names[]));
	out[0] = '\0';
	for (int i = 0; i < count; i++)
	{
		if (i > 0)
		{
			StrCat(out, maxlen, i == count - 1 ? " and " : ", ");
		}
		StrCat(out, maxlen, names[i]);
	}
}

/** "UTC+9", "UTC", "UTC-5". */
void NY_ZoneLabel(int hours, char[] out, int maxlen)
{
	if (hours == 0)
	{
		strcopy(out, maxlen, "UTC");
		return;
	}
	Format(out, maxlen, "UTC%s%d", hours > 0 ? "+" : "", hours);
}

/** "2026-12-31 10:00 UTC". */
void NY_FormatUtc(int unix, char[] out, int maxlen)
{
	int year, month, day;
	NY_CivilFromDays(unix / 86400, year, month, day);
	int second = unix % 86400;
	Format(out, maxlen, "%d-%02d-%02d %02d:%02d UTC", year, month, day, second / 3600, second % 3600 / 60);
}

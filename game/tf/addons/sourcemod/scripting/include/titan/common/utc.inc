// Date printing. Every time a player is shown is in the time zone saved on their
// titan.tf account, else UTC, and says which (#960). SourceMod's FormatTime()
// prints in the game box's own time zone, so never show a player a time made
// with it; these stocks work the calendar out from the unix timestamp instead.
#if defined _titan_common_utc_included
 #endinput
#endif
#define _titan_common_utc_included

stock const char g_sTitanUtcMonths[][] =
{
	"January", "February", "March", "April", "May", "June",
	"July", "August", "September", "October", "November", "December"
};

stock const char g_sTitanUtcWeekdays[][] = { "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" };

/**
 * Calendar fields of a unix timestamp in UTC. `weekday`: 0 = Sunday.
 * Days-to-civil conversion after Howard Hinnant's public domain algorithm.
 */
stock void Titan_UtcParts(int timestamp, int &year, int &month, int &day, int &hour, int &minute, int &weekday)
{
	int days = timestamp / 86400;
	int rest = timestamp % 86400;
	if (rest < 0)
	{
		rest += 86400;
		days--;
	}
	hour = rest / 3600;
	minute = (rest % 3600) / 60;
	// 1 January 1970 was a Thursday.
	weekday = (days + 4) % 7;
	if (weekday < 0)
	{
		weekday += 7;
	}
	int z = days + 719468;
	int era = (z >= 0 ? z : z - 146096) / 146097;
	int doe = z - era * 146097;
	int yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
	int doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
	int mp = (5 * doy + 2) / 153;
	day = doy - (153 * mp + 2) / 5 + 1;
	month = mp < 10 ? mp + 3 : mp - 9;
	year = yoe + era * 400 + (month <= 2 ? 1 : 0);
}

/*
 * A unix time in a player's zone: `offset` is seconds ahead of UTC and `label`
 * the zone's short name ("SGT", "UTC+5:45"), both from Titan_PlayerZone()
 * (common/zone.inc). Offset 0 with the label "UTC" prints UTC.
 */

/** 1796133900 → "1 December 2026 14:05 UTC". */
stock void Titan_FormatZoneDateTime(int timestamp, int offset, const char[] label, char[] out, int maxlen)
{
	int year, month, day, hour, minute, weekday;
	Titan_UtcParts(timestamp + offset, year, month, day, hour, minute, weekday);
	Format(out, maxlen, "%d %s %d %02d:%02d %s", day, g_sTitanUtcMonths[month - 1], year, hour, minute, label);
}

/** 1796133900 → "1 Dec 14:05 UTC" (menus, where a line is short). */
stock void Titan_FormatZoneShort(int timestamp, int offset, const char[] label, char[] out, int maxlen)
{
	int year, month, day, hour, minute, weekday;
	Titan_UtcParts(timestamp + offset, year, month, day, hour, minute, weekday);
	char name[4];
	strcopy(name, sizeof(name), g_sTitanUtcMonths[month - 1]);
	Format(out, maxlen, "%d %s %02d:%02d %s", day, name, hour, minute, label);
}

/** 1796133900 → "1 Dec" (no label: the caller prints it once per line). */
stock void Titan_FormatZoneDay(int timestamp, int offset, char[] out, int maxlen)
{
	int year, month, day, hour, minute, weekday;
	Titan_UtcParts(timestamp + offset, year, month, day, hour, minute, weekday);
	char name[4];
	strcopy(name, sizeof(name), g_sTitanUtcMonths[month - 1]);
	Format(out, maxlen, "%d %s", day, name);
}

/** 1796133900 → "2:05 PM" (no label). */
stock void Titan_FormatZoneTime(int timestamp, int offset, char[] out, int maxlen)
{
	int year, month, day, hour, minute, weekday;
	Titan_UtcParts(timestamp + offset, year, month, day, hour, minute, weekday);
	int hour12 = hour % 12 == 0 ? 12 : hour % 12;
	Format(out, maxlen, "%d:%02d %s", hour12, minute, hour < 12 ? "AM" : "PM");
}

/** 1796133900 → "Tue 2:05 PM" (no label: the caller prints it once per line). */
stock void Titan_FormatZoneWeekdayTime(int timestamp, int offset, char[] out, int maxlen)
{
	int year, month, day, hour, minute, weekday;
	Titan_UtcParts(timestamp + offset, year, month, day, hour, minute, weekday);
	char time[12];
	Titan_FormatZoneTime(timestamp, offset, time, sizeof(time));
	Format(out, maxlen, "%s %s", g_sTitanUtcWeekdays[weekday], time);
}

/** The daily reset for a player: "00:00 UTC (8:00 AM SGT)", or "00:00 UTC" when their clock is UTC. */
stock void Titan_FormatZoneReset(int now, int offset, const char[] label, char[] out, int maxlen)
{
	if (offset == 0)
	{
		strcopy(out, maxlen, "00:00 UTC");
		return;
	}
	char time[12];
	Titan_FormatZoneTime(now - now % 86400 + 86400, offset, time, sizeof(time));
	Format(out, maxlen, "00:00 UTC (%s %s)", time, label);
}

// Tests of the player time zone printing (include/titan/common/utc.inc, #960).
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include <titan/common/utc>

public Plugin myinfo =
{
	name = "Titan tests: titan-zone",
	author = "Titan",
	description = "SourceMod tests of titan/common/utc.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

// Tuesday 1 December 2026, 14:05:00 UTC.
#define WHEN 1796133900

public void OnPluginStart()
{
	Tests_Begin("titan-zone");
	Tests_Run("UTC", Test_Utc);
	Tests_Run("Ahead of UTC", Test_Ahead);
	Tests_Run("Behind UTC", Test_Behind);
	Tests_Run("Daily reset", Test_Reset);
	Tests_End();
}

void Test_Utc()
{
	char out[64];
	Titan_FormatZoneDateTime(WHEN, 0, "UTC", out, sizeof(out));
	AssertStrEq("date and time", out, "1 December 2026 14:05 UTC");
	Titan_FormatZoneShort(WHEN, 0, "UTC", out, sizeof(out));
	AssertStrEq("short", out, "1 Dec 14:05 UTC");
	Titan_FormatZoneDay(WHEN, 0, out, sizeof(out));
	AssertStrEq("day", out, "1 Dec");
	Titan_FormatZoneWeekdayTime(WHEN, 0, out, sizeof(out));
	AssertStrEq("weekday", out, "Tue 2:05 PM");
}

void Test_Ahead()
{
	char out[64];
	Titan_FormatZoneDateTime(WHEN, 20700, "UTC+5:45", out, sizeof(out));
	AssertStrEq("quarter-hour zone", out, "1 December 2026 19:50 UTC+5:45");
	Titan_FormatZoneDateTime(WHEN, 50400, "UTC+14", out, sizeof(out));
	AssertStrEq("next day", out, "2 December 2026 04:05 UTC+14");
	Titan_FormatZoneWeekdayTime(WHEN, 50400, out, sizeof(out));
	AssertStrEq("next weekday", out, "Wed 4:05 AM");
}

void Test_Behind()
{
	char out[64];
	Titan_FormatZoneShort(WHEN, -43200, "UTC-12", out, sizeof(out));
	AssertStrEq("same day", out, "1 Dec 02:05 UTC-12");
	Titan_FormatZoneDay(WHEN - 43200, -18000, out, sizeof(out));
	AssertStrEq("previous month", out, "30 Nov");
}

void Test_Reset()
{
	char out[64];
	Titan_FormatZoneReset(WHEN, 0, "UTC", out, sizeof(out));
	AssertStrEq("UTC only", out, "00:00 UTC");
	Titan_FormatZoneReset(WHEN, 28800, "SGT", out, sizeof(out));
	AssertStrEq("Singapore", out, "00:00 UTC (8:00 AM SGT)");
	Titan_FormatZoneReset(WHEN, -18000, "EST", out, sizeof(out));
	AssertStrEq("New York", out, "00:00 UTC (7:00 PM EST)");
}

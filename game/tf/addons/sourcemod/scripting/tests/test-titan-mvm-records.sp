// Tests of the pure parts of the records menu (titan-mvm/records-pure.sp, #1913): the texts of its
// rows, which must fit the 32 letters of a menu, and how a mission fits a search.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/times-pure.sp"
#include "../titan-mvm/rating-pure.sp"
#include "../titan-mvm/records-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm records",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/records-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-records");
	Tests_Run("Records_Group", Test_Group);
	Tests_Run("Records_TeamName", Test_TeamName);
	Tests_Run("Records_TimeText", Test_TimeText);
	Tests_Run("Records_RunRow", Test_RunRow);
	Tests_Run("Records_StarTimes", Test_StarTimes);
	Tests_Run("Records_WaveTimes", Test_WaveTimes);
	Tests_Run("Records_MissionRow", Test_MissionRow);
	Tests_Run("Records_Short", Test_Short);
	Tests_Run("Records_SearchFit", Test_SearchFit);
	Tests_End();
}

static void Group_Is(bool x1000, bool extended, int group, const char[] want)
{
	char out[24];
	AssertEq(want, Records_Group(x1000, extended), group);
	Records_GroupName(group, out, sizeof(out));
	AssertStrEq("name", out, want);
}

void Test_Group()
{
	Group_Is(false, false, 0, "Normal");
	Group_Is(true, false, 1, "x1000");
	Group_Is(false, true, 2, "Extended");
	Group_Is(true, true, 3, "x1000, extended");
}

void Test_TeamName()
{
	char out[24];
	Records_TeamName(0, out, sizeof(out));
	AssertStrEq("every size", out, "Any team size");
	Records_TeamName(1, out, sizeof(out));
	AssertStrEq("one", out, "Solo");
	Records_TeamName(6, out, sizeof(out));
	AssertStrEq("six", out, "6 players");
}

void Test_TimeText()
{
	char out[RECORDS_TIME];
	Records_TimeText(Records_Time(155123, 155), 4, out, sizeof(out));
	AssertStrEq("milliseconds", out, "2:35.123 ★★★★");
	Records_TimeText(Records_Time(0, 155), 5, out, sizeof(out));
	AssertStrEq("saved in whole seconds", out, "2:35 ★★★★★");
	Records_TimeText(Records_Time(155123, 155), 0, out, sizeof(out));
	AssertStrEq("saved without stars", out, "2:35.123");
}

void Test_RunRow()
{
	char out[RECORDS_ROW];
	Records_RunRow(155123, 4, "Name +2", out, sizeof(out));
	AssertStrEq("short", out, "2:35.123 ★★★★ Name +2");
	Records_RunRow(3725004, 5, "A very long player name +5", out, sizeof(out));
	AssertStrEq("cut to 32 letters", out, "1:02:05.004 ★★★★★ A very long..");
}

void Test_StarTimes()
{
	static const int times[RATING_TIMES] = { 750, 900, 1200, 4350 };
	char out[96];
	Records_StarTimes(times, 0, out, sizeof(out));
	AssertStrEq("5 and 4 stars", out, "★★★★★ 12:30, ★★★★ 15:00");
	Records_StarTimes(times, 2, out, sizeof(out));
	AssertStrEq("3 and 2 stars", out, "★★★ 20:00, ★★ 1:12:30");
}

void Test_WaveTimes()
{
	static const int normal[RATING_TIMES] = { 155, 190, 240, 320 };
	static const int slow[RATING_TIMES] = { 635, 730, 840, 920 };
	static const int endless[RATING_TIMES] = { 3755, 3790, 3840, 4000 };
	char out[RECORDS_ROW];
	Records_WaveTimes(3, normal, out, sizeof(out));
	AssertStrEq("all four", out, "Wave 3: 2:35 3:10 4:00 5:20");
	Records_WaveTimes(12, slow, out, sizeof(out));
	AssertStrEq("exactly 32 letters", out, "Wave 12: 10:35 12:10 14:00 15:20");
	Records_WaveTimes(12, endless, out, sizeof(out));
	AssertStrEq("the rest left out", out, "Wave 12: 1:02:35 1:03:10 ..");
}

void Test_MissionRow()
{
	char out[RECORDS_ROW];
	Records_MissionRow("Doe's Doom", "", 0, out, sizeof(out));
	AssertStrEq("no stars yet", out, "Doe's Doom");
	Records_MissionRow("Doe's Doom", "", 3, out, sizeof(out));
	AssertStrEq("best stars", out, "Doe's Doom ★★★");
	Records_MissionRow("Doe's Doom", "mvm_decoy", 3, out, sizeof(out));
	AssertStrEq("with its map", out, "Doe's Doom, decoy ★★★");
	Records_MissionRow("Doe's Doom", "ma_forest", 0, out, sizeof(out));
	AssertStrEq("a map with another start", out, "Doe's Doom, ma_forest");
	Records_MissionRow("A mission with a really long name", "", 5, out, sizeof(out));
	AssertStrEq("the stars stay", out, "A mission with a really.. ★★★★★");
}

void Test_Short()
{
	char out[RECORDS_ROW];
	Records_Short("Doe's Doom", " -> Best runs", out, sizeof(out));
	AssertStrEq("fits", out, "Doe's Doom");
	Records_Short("Siege of the Dead by Somebody", " -> Best runs", out, sizeof(out));
	AssertStrEq("19 letters are left", out, "Siege of the Dead..");
}

void Test_SearchFit()
{
	AssertEq("a word of the name", Records_SearchFit("Doe's Doom", "mvm_decoy_intermediate", "mvm_decoy", "doom"), TitanFit_Word);
	AssertEq("its map", Records_SearchFit("Doe's Doom", "mvm_decoy_intermediate", "mvm_decoy", "decoy"), TitanFit_Word);
	AssertEq("inside a word", Records_SearchFit("Doe's Doom", "mvm_decoy_intermediate", "mvm_decoy", "oom"), TitanFit_Inside);
	AssertEq("nothing", Records_SearchFit("Doe's Doom", "mvm_decoy_intermediate", "mvm_decoy", "rust"), TitanFit_None);
}

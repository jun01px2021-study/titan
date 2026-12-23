// Tests of titan-seasonal's holiday calendar logic (titan-seasonal/pure.sp):
// the bootstrap paths and what a forced `titan_force_holiday` value switches
// on; and the New Year midnights round the world (titan-seasonal/newyear_pure.sp,
// #1243) and what their show may do (#1540); and Christmas Day (titan-seasonal/christmas_pure.sp, #1611);
// and the MvM victory fireworks (titan-seasonal/fireworks_pure.sp,
// #1524); and the season's spawn room music (titan-seasonal/spawntrack_pure.sp,
// #162); and the snow's boxes and limits (titan-seasonal/snowfall_pure.sp, #1326).
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-seasonal/pure.sp"
#include "../titan-seasonal/newyear_pure.sp"
#include "../titan-seasonal/christmas_pure.sp"
#include "../titan-seasonal/fireworks_pure.sp"
#include "../titan-seasonal/spawntrack_pure.sp"
#include "../titan-seasonal/snowfall_pure.sp"
#include "seasonal-snowfall.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-seasonal",
	author = "Titan",
	description = "SourceMod tests of titan-seasonal/pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-seasonal");
	Tests_Run("Holiday_ActivePath", Test_ActivePath);
	Tests_Run("Holiday_ApplyForced single", Test_ForcedSingle);
	Tests_Run("Holiday_ApplyForced groups", Test_ForcedGroups);
	Tests_Run("Holiday_ApplyForced out of range", Test_ForcedOutOfRange);
	Tests_Run("New Year calendar", Test_NewYearCalendar);
	Tests_Run("New Year next midnight", Test_NewYearNextMidnight);
	Tests_Run("New Year places", Test_NewYearPlaces);
	Tests_Run("New Year show length", Test_NewYearShowLength);
	Tests_Run("New Year show stages", Test_NewYearStages);
	Tests_Run("New Year light bursts", Test_NewYearPartyDay);
	Tests_Run("New Year budget", Test_NewYearBudget);
	Tests_Run("New Year effects", Test_NewYearEffects);
	Tests_Run("New Year ledger", Test_NewYearLedger);
	Tests_Run("Christmas window", Test_ChristmasWindow);
	Tests_Run("Christmas next window", Test_ChristmasNextWindow);
	Tests_Run("Christmas colours", Test_ChristmasColours);
	Tests_Run("Victory fireworks steps", Test_VictorySteps);
	Tests_Run("Victory fireworks one at a time", Test_VictoryOneAtATime);
	Tests_Run("Victory fireworks end", Test_VictoryEnd);
	Tests_Run("Spawn room music", Test_SpawnTrack);
	Snowfall_RunTests();
	Tests_End();
}

static int CountActive(bool holidays[Holiday_Count])
{
	int count = 0;
	for (int i = 0; i < view_as<int>(Holiday_Count); i++)
	{
		if (holidays[i])
		{
			count++;
		}
	}
	return count;
}

void Test_ActivePath()
{
	char path[64];
	Holiday_ActivePath(Holiday_Lunar, path, sizeof(path));
	AssertStrEq("first holiday", path, "seasonal.active.lunar");
	Holiday_ActivePath(Holiday_AprilFoolsPhase1, path, sizeof(path));
	AssertStrEq("phase key", path, "seasonal.active.aprilFoolsPhase1");
	Holiday_ActivePath(Holiday_ChristmasPhase2, path, sizeof(path));
	AssertStrEq("last holiday", path, "seasonal.active.christmasPhase2");
}

void Test_ForcedSingle()
{
	bool holidays[Holiday_Count];
	Holiday_ApplyForced(1, holidays);
	AssertTrue("1 is Lunar New Year", holidays[Holiday_Lunar]);
	AssertEq("1 forces one holiday", CountActive(holidays), 1);

	for (int i = 0; i < view_as<int>(Holiday_Count); i++)
	{
		holidays[i] = true;
	}
	Holiday_ApplyForced(2, holidays);
	AssertTrue("2 is Valentines", holidays[Holiday_Valentines]);
	AssertEq("2 clears every other holiday", CountActive(holidays), 1);

	Holiday_ApplyForced(5, holidays);
	AssertTrue("5 is Rick May", holidays[Holiday_RickMay]);
	AssertEq("5 forces one holiday", CountActive(holidays), 1);

	Holiday_ApplyForced(6, holidays);
	AssertTrue("6 is the birthday", holidays[Holiday_Birthday]);
	AssertEq("6 forces one holiday", CountActive(holidays), 1);
}

void Test_ForcedGroups()
{
	bool holidays[Holiday_Count];
	Holiday_ApplyForced(3, holidays);
	AssertTrue("3: April Fools", holidays[Holiday_AprilFools]);
	AssertTrue("3: April Fools phase 1", holidays[Holiday_AprilFoolsPhase1]);
	AssertEq("3 forces the April Fools group", CountActive(holidays), 2);

	Holiday_ApplyForced(4, holidays);
	AssertTrue("4: April Fools", holidays[Holiday_AprilFools]);
	AssertEq("4 forces the April Fools group", CountActive(holidays), 2);

	Holiday_ApplyForced(8, holidays);
	AssertTrue("8: Halloween", holidays[Holiday_Halloween]);
	AssertTrue("8: Halloween phase 1", holidays[Holiday_HalloweenPhase1]);
	AssertEq("8 forces the Halloween group", CountActive(holidays), 2);

	Holiday_ApplyForced(10, holidays);
	AssertTrue("10: Christmas", holidays[Holiday_Christmas]);
	AssertTrue("10: Christmas phase 1", holidays[Holiday_ChristmasPhase1]);
	AssertTrue("10: Christmas phase 2", holidays[Holiday_ChristmasPhase2]);
	AssertEq("10 forces the Christmas group", CountActive(holidays), 3);

	Holiday_ApplyForced(11, holidays);
	AssertEq("11 forces the Christmas group", CountActive(holidays), 3);
}

void Test_ForcedOutOfRange()
{
	bool holidays[Holiday_Count];
	holidays[Holiday_Lunar] = true;
	Holiday_ApplyForced(12, holidays);
	AssertEq("12 is no holiday", CountActive(holidays), 0);
}

// The New Year midnights into 2027 (#1243): 2027-01-01 00:00 UTC is 1798761600.
#define TEST_NY_2027 1798761600

void Test_NewYearCalendar()
{
	AssertEq("epoch is day 0", NY_DaysFromCivil(1970, 1, 1), 0);
	AssertEq("2027-01-01 is day 20819", NY_DaysFromCivil(2027, 1, 1), TEST_NY_2027 / 86400);
	int year, month, day;
	NY_CivilFromDays(TEST_NY_2027 / 86400 - 1, year, month, day);
	AssertEq("day before: year", year, 2026);
	AssertEq("day before: month", month, 12);
	AssertEq("day before: day", day, 31);
	AssertEq("YearOf 31 Dec", NY_YearOf(TEST_NY_2027 - 1), 2026);
	AssertEq("YearNear 21 Dec", NY_YearNear(TEST_NY_2027 - 10 * 86400), 2027);
	AssertEq("YearNear 1 Jan", NY_YearNear(TEST_NY_2027 + 5 * 3600), 2027);
	char text[64];
	NY_FormatUtc(TEST_NY_2027 - 14 * 3600, text, sizeof(text));
	AssertStrEq("Kiritimati midnight in UTC", text, "2026-12-31 10:00 UTC");
}

void Test_NewYearNextMidnight()
{
	int at, hours, year;
	AssertFalse("21 Dec: nothing near", NY_NextMidnight(TEST_NY_2027 - 10 * 86400, at, hours, year));
	AssertTrue("31 Dec 09:00 UTC", NY_NextMidnight(TEST_NY_2027 - 15 * 3600, at, hours, year));
	AssertEq("first zone", hours, 14);
	AssertEq("first midnight", at, TEST_NY_2027 - 14 * 3600);
	AssertEq("year it turns", year, 2027);
	int tokyo = TEST_NY_2027 - 9 * 3600;
	AssertTrue("10 s after Tokyo", NY_NextMidnight(tokyo + 10, at, hours, year));
	AssertEq("still Tokyo while it lingers", hours, 9);
	AssertTrue("still on a longest show's last second", NY_NextMidnight(tokyo + NY_LINGER_MAX - 1, at, hours, year));
	AssertEq("still Tokyo", hours, 9);
	AssertTrue("after Tokyo", NY_NextMidnight(tokyo + NY_LINGER_MAX, at, hours, year));
	AssertEq("then Singapore", hours, 8);
	AssertTrue("1 Jan 11:59 UTC", NY_NextMidnight(TEST_NY_2027 + 11 * 3600 + 59 * 60, at, hours, year));
	AssertEq("last zone", hours, -12);
	AssertEq("last midnight", at, TEST_NY_2027 + 12 * 3600);
	AssertFalse("after the last", NY_NextMidnight(TEST_NY_2027 + 12 * 3600 + NY_LINGER_MAX, at, hours, year));
}

void Test_NewYearPlaces()
{
	char text[96];
	NY_FirstPlace(9, text, sizeof(text));
	AssertStrEq("first city", text, "Tokyo");
	NY_Places(9, text, sizeof(text));
	AssertStrEq("two cities", text, "Tokyo and Seoul");
	NY_Places(8, text, sizeof(text));
	AssertStrEq("three cities", text, "Singapore, Hong Kong and Perth");
	NY_Places(14, text, sizeof(text));
	AssertStrEq("one place", text, "Kiritimati");
	NY_Places(15, text, sizeof(text));
	AssertStrEq("no such zone", text, "");
	NY_ZoneLabel(14, text, sizeof(text));
	AssertStrEq("east label", text, "UTC+14");
	NY_ZoneLabel(0, text, sizeof(text));
	AssertStrEq("UTC label", text, "UTC");
	NY_ZoneLabel(-5, text, sizeof(text));
	AssertStrEq("west label", text, "UTC-5");
}

void Test_NewYearShowLength()
{
	AssertEq("UTC+8 is the longest", NY_ShowSeconds(8, false), NY_SHOW_LONGEST);
	AssertEq("Tokyo is a big one", NY_ShowSeconds(9, false), NY_SHOW_BIG);
	AssertEq("New York too", NY_ShowSeconds(-5, false), NY_SHOW_BIG);
	AssertEq("Kiritimati", NY_ShowSeconds(14, false), NY_SHOW);
	AssertEq("Baker Island", NY_ShowSeconds(-12, false), NY_SHOW);
	for (int hours = NY_FIRST_ZONE; hours >= NY_LAST_ZONE; hours--)
	{
		AssertTrue("none longer than UTC+8's", NY_ShowSeconds(hours, false) <= NY_SHOW_LONGEST);
		AssertEq("MvM gets half", NY_ShowSeconds(hours, true), NY_ShowSeconds(hours, false) / 2);
		AssertTrue("room for every stage", NY_ShowSeconds(hours, true) > NY_OPENING + NY_FINALE);
	}
}

static void AssertStage(const char[] what, NyStage got, NyStage want)
{
	AssertEq(what, view_as<int>(got), view_as<int>(want));
}

void Test_NewYearStages()
{
	AssertStage("on the stroke", NY_StageAt(0, 60), NyStage_Opening);
	AssertStage("the opening's last second", NY_StageAt(NY_OPENING - 1, 60), NyStage_Opening);
	AssertStage("the middle", NY_StageAt(NY_OPENING, 60), NyStage_Steady);
	AssertStage("before the finale", NY_StageAt(59 - NY_FINALE, 60), NyStage_Steady);
	AssertStage("the finale", NY_StageAt(60 - NY_FINALE, 60), NyStage_Finale);
	AssertStage("its last second", NY_StageAt(59, 60), NyStage_Finale);
	AssertStage("over", NY_StageAt(60, 60), NyStage_Over);
	AssertStage("no show", NY_StageAt(5, 0), NyStage_Over);

	AssertEq("the opening is full", NY_StageBudget(1000, NyStage_Opening), 800);
	AssertEq("the middle is steady", NY_StageBudget(1000, NyStage_Steady), 400);
	AssertEq("the finale takes it all", NY_StageBudget(1000, NyStage_Finale), 1000);
	AssertEq("nothing after it", NY_StageBudget(1000, NyStage_Over), 0);

	AssertEq("eleven: none yet", NY_CountBursts(NY_COUNT + 1), 0);
	AssertEq("ten", NY_CountBursts(10), 1);
	AssertEq("five", NY_CountBursts(5), 2);
	AssertEq("one", NY_CountBursts(1), 4);
	AssertEq("nought is the show's", NY_CountBursts(0), 0);
	for (int left = NY_COUNT; left > 1; left--)
	{
		AssertTrue("grows with the count", NY_CountBursts(left - 1) >= NY_CountBursts(left));
	}
}

void Test_NewYearPartyDay()
{
	AssertFalse("30 Dec", NY_PartyDay(TEST_NY_2027 - 86401));
	AssertTrue("31 Dec 00:00 UTC", NY_PartyDay(TEST_NY_2027 - 86400));
	AssertTrue("1 Jan 00:00 UTC", NY_PartyDay(TEST_NY_2027));
	AssertTrue("1 Jan 23:59 UTC", NY_PartyDay(TEST_NY_2027 + 86399));
	AssertFalse("2 Jan", NY_PartyDay(TEST_NY_2027 + 86400));
	AssertTrue("a light burst is over before the next", float(NY_LIGHT_MIN) > NY_FX_LIFE_MAX);
}

void Test_NewYearBudget()
{
	AssertEq("a few players", NY_Budget(8, 0, false, false, 1.0), NY_BUDGET);
	AssertEq("a full server", NY_Budget(32, 0, false, false, 1.0), 400);
	AssertEq("a hundred players", NY_Budget(100, 0, false, false, 1.0), 400);
	AssertTrue("more players, less for each", NY_Budget(24, 0, false, false, 1.0) < NY_Budget(12, 0, false, false, 1.0));
	AssertEq("robots count like players", NY_Budget(6, 18, false, false, 1.0), NY_Budget(24, 0, false, false, 1.0));
	AssertEq("MvM in a quiet moment", NY_Budget(6, 0, true, false, 1.0), NY_BUDGET_MVM);
	for (int heads = 0; heads <= 40; heads++)
	{
		AssertTrue("MvM is the lightest", NY_Budget(heads, 0, true, false, 1.0) < NY_Budget(100, 0, false, false, 1.0));
	}
	AssertEq("less in the snow", NY_Budget(8, 0, false, true, 1.0), 600);
	AssertEq("half the intensity", NY_Budget(8, 0, false, false, 0.5), 500);
	AssertEq("intensity 0 is no effects", NY_Budget(8, 0, false, false, 0.0), 0);
	AssertEq("never past twice", NY_Budget(8, 0, false, false, 50.0), 2 * NY_BUDGET);
}

void Test_NewYearEffects()
{
	char name[64];
	for (int fx = 0; fx < NY_FX; fx++)
	{
		NY_FxName(fx, name, sizeof(name));
		AssertTrue("has a name", name[0] != '\0');
		AssertEq("never the looping one", StrContains(name, "utaunt_firework_teamcolor"), -1);
		AssertTrue("ends by itself", NY_FxLife(fx) > 0.0 && NY_FxLife(fx) <= NY_FX_LIFE_MAX);
		AssertTrue("fits a full server's budget", NY_FxWeight(fx) > 0 && NY_FxWeight(fx) <= NY_Budget(100, 0, false, false, 1.0));
	}
	for (int kind = NY_KIND_BIG; kind <= NY_KIND_RAIN; kind++)
	{
		for (int roll = 0; roll < 8; roll++)
		{
			int fx = NY_PickFx(kind, NY_BUDGET, roll);
			AssertTrue("every kind has effects", fx != -1);
			AssertEq("and only its own", NY_FxKind(fx), kind);
		}
		AssertEq("no room, no effect", NY_PickFx(kind, 0, 3), -1);
	}
	int fits = NY_PickFx(NY_KIND_BIG, 90, 7);
	AssertTrue("one that fits the room left", fits != -1 && NY_FxWeight(fits) <= 90);
	AssertTrue("sparks fit the busiest MvM", NY_PickFx(NY_KIND_SPARK, NY_Budget(6, 22, true, true, 1.0), 0) != -1);
}

void Test_NewYearLedger()
{
	float ends[4];
	int weights[4];
	AssertEq("nothing alive", NY_Alive(ends, 4, 100.0), 0);
	AssertTrue("the first fits", NY_Take(ends, weights, 4, 100.0, 120, 2.0, 250));
	AssertTrue("the second too", NY_Take(ends, weights, 4, 100.0, 100, 4.0, 250));
	AssertFalse("the third is over the budget", NY_Take(ends, weights, 4, 100.0, 32, 5.0, 250));
	AssertEq("two alive", NY_Alive(ends, 4, 101.0), 2);
	AssertEq("their particles", NY_Load(ends, weights, 4, 101.0), 220);
	AssertEq("the first is gone", NY_Load(ends, weights, 4, 102.0), 100);
	AssertTrue("room again", NY_Take(ends, weights, 4, 102.0, 32, 5.0, 250));
	AssertEq("all gone", NY_Alive(ends, 4, 107.0), 0);
	for (int i = 0; i < 4; i++)
	{
		AssertTrue("a slot for each", NY_Take(ends, weights, 4, 200.0, 1, 5.0, 250));
	}
	AssertFalse("no slot left", NY_Take(ends, weights, 4, 200.0, 1, 5.0, 250));
}

#define TEST_XMAS_START 1798106400 // 2026-12-24 10:00 UTC
#define TEST_XMAS_END   1798286400 // 2026-12-26 12:00 UTC

void Test_ChristmasWindow()
{
	int start, end;
	XM_Window(2026, start, end);
	AssertEq("starts at UTC+14", start, TEST_XMAS_START);
	AssertEq("ends at UTC-12", end, TEST_XMAS_END);
	AssertEq("50 hours", end - start, 50 * 3600);
	XM_Window(2028, start, end);
	AssertEq("a leap year starts", start, 1861264800);
	AssertEq("a leap year ends", end, 1861444800);
	AssertFalse("a second before", XM_Active(TEST_XMAS_START - 1));
	AssertTrue("the first second", XM_Active(TEST_XMAS_START));
	AssertTrue("the last second", XM_Active(TEST_XMAS_END - 1));
	AssertFalse("over", XM_Active(TEST_XMAS_END));
	AssertFalse("31 December", XM_Active(1798761599));
	AssertFalse("1 January", XM_Active(1798761600));
	AssertTrue("the year after", XM_Active(1829692800));
}

void Test_ChristmasNextWindow()
{
	int start, end;
	XM_NextWindow(1767225600, start, end);
	AssertEq("this year's", start, TEST_XMAS_START);
	XM_NextWindow(TEST_XMAS_END - 1, start, end);
	AssertEq("the running one", start, TEST_XMAS_START);
	XM_NextWindow(TEST_XMAS_END, start, end);
	AssertEq("next year's once it is over", start, 1829642400);
	XM_NextWindow(1798761600, start, end);
	AssertEq("after the year change", start, 1829642400);
}

static void AssertColour(const char[] what, int now, float centre, const int want[3])
{
	int rgb[3];
	XM_LetterColor(now, centre, rgb);
	for (int i = 0; i < 3; i++)
	{
		AssertEq(what, rgb[i], want[i]);
	}
}

void Test_ChristmasColours()
{
	char text[] = XM_TEXT;
	int letters = 0;
	for (int i = 0; text[i] != '\0'; i++)
	{
		letters += text[i] != ' ' ? 1 : 0;
	}
	AssertEq("one entity per letter", letters, XM_LETTERS);
	int start = 1000 * XM_PERIOD;
	AssertColour("red on the left", start, 0.0, g_iXMRed);
	AssertColour("green on the right", start, 1.0, g_iXMGreen);
	AssertColour("half a wave later the left is green", start + XM_PERIOD / 2, 0.0, g_iXMGreen);
	AssertColour("and the right red", start + XM_PERIOD / 2, 1.0, g_iXMRed);
	AssertColour("no change within a step", start + XM_STEP - 1, 0.0, g_iXMRed);
	int now[3], later[3];
	XM_LetterColor(start, 0.5, now);
	AssertTrue("the middle stays bright", now[0] > 150 && now[1] > 140);
	XM_LetterColor(start + XM_PERIOD / 4, 1.0, later);
	AssertEq("the colours move left to right", later[0], now[0]);
}

#define TEST_WIN 1798000000

static void AssertStep(const char[] what, FwStep got, FwStep want)
{
	AssertEq(what, view_as<int>(got), view_as<int>(want));
}

void Test_VictorySteps()
{
	int open = TEST_WIN + VICTORY_SECONDS;
	AssertStep("a win opens", Fw_VictoryStep(TEST_WIN, open, VICTORY_FOREVER, 0), FwStep_Opening);
	AssertStep("the opening's cap", Fw_VictoryStep(TEST_WIN + 5, open, VICTORY_FOREVER, VICTORY_MAX_BURSTS), FwStep_Steady);
	AssertStep("the opening's time", Fw_VictoryStep(open, open, VICTORY_FOREVER, 3), FwStep_Steady);
	AssertStep("hours later", Fw_VictoryStep(TEST_WIN + 6 * 3600, open, VICTORY_FOREVER, 4000), FwStep_Steady);
	AssertStep("a short test ends by its cap", Fw_VictoryStep(TEST_WIN + 5, open, open, VICTORY_MAX_BURSTS), FwStep_Done);
	AssertStep("a short test ends by time", Fw_VictoryStep(open, open, open, 3), FwStep_Done);
	AssertStep("a 10 minute test goes on", Fw_VictoryStep(TEST_WIN + 599, open, TEST_WIN + 600, 90), FwStep_Steady);
	AssertStep("and ends", Fw_VictoryStep(TEST_WIN + 600, open, TEST_WIN + 600, 90), FwStep_Done);
}

void Test_VictoryOneAtATime()
{
	AssertEq("room for one firework", VICTORY_STEADY_LIVE, FW_PER_FIREWORK);
	AssertTrue("gone before the next one", VICTORY_STEADY_MIN > VICTORY_HEIGHT / FW_SPEED + FW_BURST_LIFE);
	AssertTrue("lighter than the opening", VICTORY_STEADY_LIVE < VICTORY_MAX_LIVE);
}

void Test_VictoryEnd()
{
	AssertTrue("a new setup ends it", Fw_SetupBegan(true, false, true));
	AssertFalse("still the same setup", Fw_SetupBegan(true, true, true));
	AssertFalse("the opening only watches", Fw_SetupBegan(false, false, true));
	AssertFalse("no setup", Fw_SetupBegan(true, true, false));
	AssertTrue("another mission ends it", Fw_MissionChanged("scripts/population/mvm_decoy.pop", "scripts/population/mvm_decoy_advanced.pop"));
	AssertFalse("the same mission", Fw_MissionChanged("scripts/population/mvm_decoy.pop", "scripts/population/MVM_decoy.pop"));
	AssertFalse("no name yet", Fw_MissionChanged("scripts/population/mvm_decoy.pop", ""));
}

void Test_SpawnTrack()
{
	bool holidays[Holiday_Count];
	AssertEq("no holiday, no music", SpawnTrack_Pick(holidays, 7), -1);
	holidays[Holiday_Lunar] = true;
	AssertEq("Lunar New Year has none", SpawnTrack_Pick(holidays, 7), -1);
	Holiday_ApplyForced(9, holidays);
	char text[PLATFORM_MAX_PATH];
	SpawnTrack_Title(SpawnTrack_Pick(holidays, 0), text, sizeof(text));
	AssertStrEq("Christmas, first map", text, "Rocket Jump Waltz");
	SpawnTrack_Title(SpawnTrack_Pick(holidays, 1), text, sizeof(text));
	AssertStrEq("Christmas, another map", text, "Petite Chou-Fleur");
	SpawnTrack_Sound(SpawnTrack_Pick(holidays, 1), text, sizeof(text));
	AssertStrEq("the file of that title", text, "#ui/gamestartup6.mp3");
	SpawnTrack_Intro(SpawnTrack_Pick(holidays, 1), 4, text, sizeof(text));
	AssertStrEq("starts with the last bells", text, "misc/jingle_bells/jingle_bells_nm_05.wav");
	SpawnTrack_Intro(SpawnTrack_Pick(holidays, 1), 5, text, sizeof(text));
	AssertStrEq("and round to the first", text, "misc/jingle_bells/jingle_bells_nm_01.wav");
	Holiday_ApplyForced(7, holidays);
	int track = SpawnTrack_Pick(holidays, 1);
	SpawnTrack_Title(track, text, sizeof(text));
	AssertStrEq("Halloween", text, "Misfortune Teller");
	SpawnTrack_Intro(track, 1, text, sizeof(text));
	AssertStrEq("no bells at Halloween", text, "");
	Holiday_ApplyForced(5, holidays);
	SpawnTrack_Title(SpawnTrack_Pick(holidays, 9999), text, sizeof(text));
	AssertStrEq("Rick May", text, "Saluting the Fallen");
}

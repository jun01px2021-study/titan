// Tests of the pure rules of titan-mvm's Halloween bosses (titan-mvm/boss-pure.sp, #883): the
// health per defender and at x1000, the hit cap, which waves get a boss, the next boss, the
// command names, the spawn spot score, the clock and when a boss counts as defeated. Run by
// `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/boss-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm Halloween bosses",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/boss-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-bosses");
	Tests_Run("Boss_Health", Test_Health);
	Tests_Run("Boss_CapHit", Test_CapHit);
	Tests_Run("Boss_Due", Test_Due);
	Tests_Run("Boss_PickType", Test_PickType);
	Tests_Run("Boss_ParseType", Test_ParseType);
	Tests_Run("Boss_SpotScore", Test_SpotScore);
	Tests_Run("Boss_FormatClock", Test_FormatClock);
	Tests_Run("Boss_WasDefeated", Test_WasDefeated);
	Tests_End();
}

void Test_Health()
{
	AssertEq("MONOCULUS! 6 defenders", Boss_Health(BOSS_MONOCULUS, 6, 100.0, 1.0), 9200);
	AssertEq("Merasmus 6 defenders", Boss_Health(BOSS_MERASMUS, 6, 100.0, 1.0), 48750);
	AssertEq("Skeleton King 6 defenders", Boss_Health(BOSS_SKELETON_KING, 6, 100.0, 1.0), 7300);
	AssertEq("0 defenders count as 1", Boss_Health(BOSS_MONOCULUS, 0, 100.0, 1.0), 8200);
	AssertEq("half", Boss_Health(BOSS_MONOCULUS, 6, 50.0, 1.0), 4600);
	AssertEq("x1000", Boss_Health(BOSS_MONOCULUS, 6, 100.0, 2.6), 23920);
	AssertEq("x1000 under 1 is 1", Boss_Health(BOSS_MONOCULUS, 6, 100.0, 0.5), 9200);
	AssertEq("capped", Boss_Health(BOSS_MERASMUS, 100, 1000.0, 50.0), BOSS_HEALTH_MAX);
	AssertEq("bad type", Boss_Health(7, 6, 100.0, 1.0), 1);
}

void Test_CapHit()
{
	AssertEq("under the cap", RoundToNearest(Boss_CapHit(90.0, 150.0)), 90);
	AssertEq("over the cap", RoundToNearest(Boss_CapHit(5000.0, 150.0)), 150);
	AssertEq("no cap", RoundToNearest(Boss_CapHit(5000.0, 0.0)), 5000);
}

void Test_Due()
{
	AssertFalse("first wave", Boss_Due(0, 3));
	AssertFalse("2 cleared", Boss_Due(2, 3));
	AssertTrue("3 cleared", Boss_Due(3, 3));
	AssertFalse("4 cleared", Boss_Due(4, 3));
	AssertTrue("6 cleared", Boss_Due(6, 3));
	AssertTrue("every wave", Boss_Due(1, 1));
	AssertFalse("every 0", Boss_Due(3, 0));
}

void Test_PickType()
{
	for (int roll = 0; roll < 20; roll++)
	{
		int type = Boss_PickType(BOSS_MERASMUS, roll);
		AssertTrue("not the last one", type != BOSS_MERASMUS && type >= 0 && type < BOSS_TYPES);
	}
	AssertEq("after MONOCULUS!, roll 0", Boss_PickType(BOSS_MONOCULUS, 0), BOSS_MERASMUS);
	AssertEq("after MONOCULUS!, roll 1", Boss_PickType(BOSS_MONOCULUS, 1), BOSS_SKELETON_KING);
	AssertEq("after the King, roll 1", Boss_PickType(BOSS_SKELETON_KING, 1), BOSS_MERASMUS);
	AssertEq("first boss, roll 2", Boss_PickType(BOSS_NONE, 2), BOSS_SKELETON_KING);
	AssertEq("negative roll", Boss_PickType(BOSS_NONE, -1), BOSS_MERASMUS);
}

void Test_ParseType()
{
	AssertEq("monoculus", Boss_ParseType("monoculus"), BOSS_MONOCULUS);
	AssertEq("eye", Boss_ParseType("EYE"), BOSS_MONOCULUS);
	AssertEq("merasmus", Boss_ParseType("Merasmus"), BOSS_MERASMUS);
	AssertEq("skeleton", Boss_ParseType("skeleton"), BOSS_SKELETON_KING);
	AssertEq("king", Boss_ParseType("king"), BOSS_SKELETON_KING);
	AssertEq("horsemann is not a boss here", Boss_ParseType("horsemann"), BOSS_NONE);
}

void Test_SpotScore()
{
	AssertEq("best distance", RoundToNearest(Boss_SpotScore(1300.0, true)), 0);
	AssertEq("a bit far", RoundToNearest(Boss_SpotScore(1500.0, true)), 200);
	AssertEq("too close", RoundToNearest(Boss_SpotScore(500.0, true)), 50800);
	AssertEq("too far", RoundToNearest(Boss_SpotScore(3000.0, true)), 51700);
	AssertEq("no defender", RoundToNearest(Boss_SpotScore(0.0, false)), 100000);
	AssertTrue("in range beats out of range", Boss_SpotScore(2300.0, true) < Boss_SpotScore(650.0, true));
}

void Test_FormatClock()
{
	char clock[16];
	Boss_FormatClock(120, clock, sizeof(clock));
	AssertStrEq("2 minutes", clock, "2:00");
	Boss_FormatClock(95, clock, sizeof(clock));
	AssertStrEq("95 seconds", clock, "1:35");
	Boss_FormatClock(-4, clock, sizeof(clock));
	AssertStrEq("never negative", clock, "0:00");
}

void Test_WasDefeated()
{
	AssertTrue("out of health", Boss_WasDefeated(true, 0, 0));
	AssertTrue("took damage", Boss_WasDefeated(true, 500, 1200));
	AssertFalse("removed untouched", Boss_WasDefeated(true, 500, 0));
	AssertFalse("after its time", Boss_WasDefeated(false, 0, 1200));
}

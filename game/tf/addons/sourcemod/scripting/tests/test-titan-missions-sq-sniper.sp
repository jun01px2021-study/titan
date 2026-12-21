// Tests of the sniper nest side quest's rules (titan-missions/sidequest-sniper-rules.sp,
// #1183): the elite Sniper's health, who may be picked, the nest score and pick, and the result.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-sniper-rules.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions sniper nest",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-sniper-rules.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sq-sniper");
	Tests_Run("SideQuest_SniperHealth", Test_Health);
	Tests_Run("SideQuest_SniperBonus", Test_Bonus);
	Tests_Run("SideQuest_SniperPickable", Test_Pickable);
	Tests_Run("SideQuest_SniperSpotScore", Test_SpotScore);
	Tests_Run("SideQuest_SniperBestSpot", Test_BestSpot);
	Tests_Run("SideQuest_SniperResult", Test_Result);
	Tests_Run("kind id", Test_KindId);
	Tests_End();
}

void Test_Health()
{
	AssertEq("no defenders", SideQuest_SniperHealth(0), 1200);
	AssertEq("negative counts as none", SideQuest_SniperHealth(-3), 1200);
	AssertEq("one defender", SideQuest_SniperHealth(1), 1350);
	AssertEq("six defenders", SideQuest_SniperHealth(6), 2100);
	AssertEq("twelve reach the cap", SideQuest_SniperHealth(12), 3000);
	AssertEq("capped", SideQuest_SniperHealth(32), 3000);
}

void Test_Bonus()
{
	AssertEq("stock Sniper", SideQuest_SniperBonus(1500, 125), 1375);
	AssertEq("already as healthy", SideQuest_SniperBonus(1500, 1500), 0);
	AssertEq("healthier already", SideQuest_SniperBonus(1500, 2000), 0);
}

void Test_Pickable()
{
	AssertTrue("robot Sniper", SideQuest_SniperPickable(true, true, true, false, false));
	AssertFalse("another class", SideQuest_SniperPickable(false, true, true, false, false));
	AssertFalse("dead", SideQuest_SniperPickable(true, false, true, false, false));
	AssertFalse("not a robot", SideQuest_SniperPickable(true, true, false, false, false));
	AssertFalse("giant", SideQuest_SniperPickable(true, true, true, true, false));
	AssertFalse("bomb carrier", SideQuest_SniperPickable(true, true, true, false, true));
}

void Test_SpotScore()
{
	AssertTrue("too near", SideQuest_SniperSpotScore(400.0, 300.0, true) < 0.0);
	AssertTrue("too far", SideQuest_SniperSpotScore(400.0, 3500.0, true) < 0.0);
	float high = SideQuest_SniperSpotScore(400.0, 1400.0, false);
	float low = SideQuest_SniperSpotScore(0.0, 1400.0, false);
	float below = SideQuest_SniperSpotScore(-200.0, 1400.0, false);
	AssertTrue("in range is a nest", low >= 0.0);
	AssertTrue("higher is better", high > low);
	AssertTrue("below the hatch is worse", below < low);
	AssertTrue("a view is better", SideQuest_SniperSpotScore(0.0, 1400.0, true) > low);
	AssertTrue("best distance is better", low > SideQuest_SniperSpotScore(0.0, 2600.0, false));
	AssertTrue("height counts up to a cap", SideQuest_SniperSpotScore(5000.0, 1400.0, false) == SideQuest_SniperSpotScore(768.0, 1400.0, false));
	AssertTrue("never negative in range", SideQuest_SniperSpotScore(-5000.0, 2999.0, false) >= 0.0);
}

void Test_BestSpot()
{
	float scores[4] = { -1.0, 300.0, 900.0, 450.0 };
	AssertEq("none", SideQuest_SniperBestSpot(scores, 0), -1);
	AssertEq("only unusable", SideQuest_SniperBestSpot(scores, 1), -1);
	AssertEq("highest", SideQuest_SniperBestSpot(scores, 4), 2);
	AssertEq("first two", SideQuest_SniperBestSpot(scores, 2), 1);
	float ties[2] = { 500.0, 500.0 };
	AssertEq("a tie keeps the first", SideQuest_SniperBestSpot(ties, 2), 0);
}

void Test_Result()
{
	AssertEq("running", SideQuest_SniperResult(true, true, false, false), 0);
	AssertEq("killed", SideQuest_SniperResult(true, false, true, false), 1);
	AssertEq("killed at the bell", SideQuest_SniperResult(true, false, true, true), 1);
	AssertEq("clock ran out", SideQuest_SniperResult(true, true, false, true), -1);
	AssertEq("died another way", SideQuest_SniperResult(true, false, false, false), -1);
	AssertEq("left the game", SideQuest_SniperResult(false, false, false, false), -1);
}

void Test_KindId()
{
	AssertEq("id", SideQuest_KindFromId("sniper"), SQ_KIND_SNIPER);
	AssertTrue("MvM only", SideQuest_MvMOnly(SQ_KIND_SNIPER));
}

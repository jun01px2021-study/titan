// Tests of the pickup and cart race rules (titan-missions/sidequest-rules-race.sp,
// #941 items 3, 4, 5, 7): gold rush, duck hunt, intel heist and cart race.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-rules-race.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions pickup races",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-rules-race.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sidequests-pickups");
	Tests_Run("SideQuest_PickupRaceKinds", Test_PickupRaceKinds);
	Tests_Run("SideQuest_RaceScoreUnit", Test_RaceScoreUnit);
	Tests_Run("SideQuest_RaceScoreTextAs", Test_RaceScoreTextAs);
	Tests_Run("SideQuest_PickupCount", Test_PickupCount);
	Tests_Run("SideQuest_InReach", Test_InReach);
	Tests_Run("SideQuest_CountRaceEnd", Test_CountRaceEnd);
	Tests_Run("SideQuest_CartRate", Test_CartRate);
	Tests_Run("SideQuest_CartStep", Test_CartStep);
	Tests_Run("SideQuest_CartWinner", Test_CartWinner);
	Tests_Run("SideQuest_PathPoint", Test_PathPoint);
	Tests_Run("SideQuest_ClosestTo", Test_ClosestTo);
	Tests_End();
}

void Test_PickupRaceKinds()
{
	AssertTrue("gold rush", SideQuest_IsRaceKind(SQ_KIND_GOLDRUSH));
	AssertTrue("ducks", SideQuest_IsRaceKind(SQ_KIND_DUCKS));
	AssertTrue("heist", SideQuest_IsRaceKind(SQ_KIND_HEIST));
	AssertTrue("cart", SideQuest_IsRaceKind(SQ_KIND_CART));
	AssertEq("goldrush id", SideQuest_KindFromId("GoldRush"), SQ_KIND_GOLDRUSH);
	AssertEq("ducks id", SideQuest_KindFromId("ducks"), SQ_KIND_DUCKS);
	AssertEq("heist id", SideQuest_KindFromId("heist"), SQ_KIND_HEIST);
	AssertEq("cart id", SideQuest_KindFromId("CART"), SQ_KIND_CART);
}

void Test_RaceScoreUnit()
{
	AssertEq("hot zone counts seconds", SideQuest_RaceScoreUnit(SQ_KIND_HOTZONE), SQ_SCORE_SECONDS);
	AssertEq("heist counts carry seconds", SideQuest_RaceScoreUnit(SQ_KIND_HEIST), SQ_SCORE_SECONDS);
	AssertEq("gold rush counts bars", SideQuest_RaceScoreUnit(SQ_KIND_GOLDRUSH), SQ_SCORE_COUNT);
	AssertEq("ducks counts ducks", SideQuest_RaceScoreUnit(SQ_KIND_DUCKS), SQ_SCORE_COUNT);
	AssertEq("cart counts percent", SideQuest_RaceScoreUnit(SQ_KIND_CART), SQ_SCORE_PERCENT);
}

void Test_RaceScoreTextAs()
{
	char text[48];
	SideQuest_RaceScoreTextAs(5.0, 3.0, SQ_SCORE_COUNT, text, sizeof(text));
	AssertStrEq("count", text, "RED 5 / BLU 3");
	SideQuest_RaceScoreTextAs(40.9, 0.0, SQ_SCORE_PERCENT, text, sizeof(text));
	AssertStrEq("percent spelled out (#1283)", text, "RED 40 percent / BLU 0 percent");
	SideQuest_RaceScoreTextAs(12.5, 7.0, SQ_SCORE_SECONDS, text, sizeof(text));
	AssertStrEq("seconds", text, "RED 12 s / BLU 7 s");
}

void Test_PickupCount()
{
	AssertEq("empty server", SideQuest_PickupCount(0, 3, 4, 8), 3);
	AssertEq("8 humans", SideQuest_PickupCount(8, 3, 4, 8), 5);
	AssertEq("capped", SideQuest_PickupCount(32, 3, 4, 8), 8);
	AssertEq("ducks 9 humans", SideQuest_PickupCount(9, 4, 3, 8), 7);
	AssertEq("at least one", SideQuest_PickupCount(0, 0, 0, 8), 1);
}

void Test_InReach()
{
	float at[3] = { 100.0, 100.0, 0.0 };
	float near[3] = { 140.0, 140.0, 30.0 };
	float far[3] = { 200.0, 100.0, 0.0 };
	float above[3] = { 100.0, 100.0, 100.0 };
	AssertTrue("near", SideQuest_InReach(near, at, 64.0, 72.0));
	AssertFalse("too far", SideQuest_InReach(far, at, 64.0, 72.0));
	AssertFalse("too high", SideQuest_InReach(above, at, 64.0, 72.0));
	AssertTrue("on the edge", SideQuest_InReach(far, at, 100.0, 72.0));
}

void Test_CountRaceEnd()
{
	AssertEq("running", SideQuest_CountRaceEnd(2, 1, 4, false), 0);
	AssertEq("endless runs", SideQuest_CountRaceEnd(9, 0, -1, false), 0);
	AssertEq("time up RED", SideQuest_CountRaceEnd(3, 1, -1, true), SQ_TEAM_RED);
	AssertEq("time up tie", SideQuest_CountRaceEnd(2, 2, 3, true), -1);
	AssertEq("none left BLU", SideQuest_CountRaceEnd(2, 4, 0, false), SQ_TEAM_BLU);
	AssertEq("none left, nobody", SideQuest_CountRaceEnd(0, 0, 0, false), -1);
	AssertEq("lead out of reach", SideQuest_CountRaceEnd(5, 1, 3, false), SQ_TEAM_RED);
	AssertEq("lead could still be caught", SideQuest_CountRaceEnd(4, 1, 3, false), 0);
}

void Test_CartRate()
{
	AssertTrue("nobody", SideQuest_CartRate(0) == 0.0);
	AssertTrue("one", SideQuest_CartRate(1) == 1.0);
	AssertTrue("two", SideQuest_CartRate(2) == 1.5);
	AssertTrue("three", FloatAbs(SideQuest_CartRate(3) - 1.8333) < 0.001);
	AssertTrue("capped at three", SideQuest_CartRate(6) == SideQuest_CartRate(3));
}

void Test_CartStep()
{
	AssertTrue("RED pushes to +", FloatAbs(SideQuest_CartStep(0.0, 1, 0, 40.0, 4.0) - 0.1) < 0.0001);
	AssertTrue("BLU pushes to -", FloatAbs(SideQuest_CartStep(0.0, 0, 2, 40.0, 4.0) + 0.15) < 0.0001);
	AssertTrue("contested stands", SideQuest_CartStep(0.3, 1, 1, 40.0, 4.0) == 0.3);
	AssertTrue("empty stands, no roll back", SideQuest_CartStep(-0.4, 0, 0, 40.0, 4.0) == -0.4);
	AssertTrue("RED back over the start", SideQuest_CartStep(-0.05, 1, 0, 40.0, 4.0) > 0.0);
	AssertTrue("clamped at RED's goal", SideQuest_CartStep(0.99, 3, 0, 40.0, 4.0) == 1.0);
	AssertTrue("clamped at BLU's goal", SideQuest_CartStep(-0.99, 0, 3, 40.0, 4.0) == -1.0);
}

void Test_CartWinner()
{
	AssertEq("RED goal", SideQuest_CartWinner(1.0), SQ_TEAM_RED);
	AssertEq("BLU goal", SideQuest_CartWinner(-1.0), SQ_TEAM_BLU);
	AssertEq("on the way", SideQuest_CartWinner(0.98), 0);
}

void Test_PathPoint()
{
	float path[3][3] = { { 0.0, 0.0, 0.0 }, { 100.0, 0.0, 0.0 }, { 100.0, 100.0, 0.0 } };
	float out[3];
	AssertTrue("length", SideQuest_PathLength(path, 3) == 200.0);
	AssertEq("first segment", SideQuest_PathPoint(path, 3, 50.0, out), 0);
	AssertTrue("halfway down it", out[0] == 50.0 && out[1] == 0.0);
	AssertEq("second segment", SideQuest_PathPoint(path, 3, 150.0, out), 1);
	AssertTrue("halfway down that", out[0] == 100.0 && out[1] == 50.0);
	AssertEq("before the start", SideQuest_PathPoint(path, 3, -10.0, out), 0);
	AssertTrue("at the start", out[0] == 0.0 && out[1] == 0.0);
	AssertEq("past the end", SideQuest_PathPoint(path, 3, 999.0, out), 1);
	AssertTrue("at the end", out[0] == 100.0 && out[1] == 100.0);
	AssertEq("no path", SideQuest_PathPoint(path, 0, 10.0, out), -1);
}

void Test_ClosestTo()
{
	float values[4] = { 900.0, 1700.0, 2400.0, 1450.0 };
	AssertEq("nearest to 1600", SideQuest_ClosestTo(values, 4, 1600.0), 1);
	AssertEq("nearest to 0", SideQuest_ClosestTo(values, 4, 0.0), 0);
	AssertEq("none", SideQuest_ClosestTo(values, 0, 0.0), -1);
}

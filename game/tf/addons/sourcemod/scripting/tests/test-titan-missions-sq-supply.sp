// Tests of the supply run rules (titan-missions/sidequest-supply-rules.sp,
// #1185): never on CTF maps, the pickup reach, the drop zone check, the
// ground timer, the result and the run's progress.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-supply-rules.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions supply run",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-supply-rules.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sq-supply");
	Tests_Run("SideQuest_SupplyKind", Test_SupplyKind);
	Tests_Run("SideQuest_SupplyBlocked", Test_SupplyBlocked);
	Tests_Run("SideQuest_SupplyWithin", Test_SupplyWithin);
	Tests_Run("SideQuest_SupplyCanPick", Test_SupplyCanPick);
	Tests_Run("SideQuest_SupplyGroundLeft", Test_SupplyGroundLeft);
	Tests_Run("SideQuest_SupplyResult", Test_SupplyResult);
	Tests_Run("SideQuest_SupplyProgress", Test_SupplyProgress);
	Tests_End();
}

void Test_SupplyKind()
{
	AssertEq("id", SideQuest_KindFromId("supply"), SQ_KIND_SUPPLY);
	AssertFalse("not MvM only", SideQuest_MvMOnly(SQ_KIND_SUPPLY));
}

void Test_SupplyBlocked()
{
	AssertTrue("ctf_ map", SideQuest_SupplyBlocked("ctf_2fort", false, false));
	AssertTrue("ctf_ any case", SideQuest_SupplyBlocked("CTF_Turbine", false, false));
	AssertTrue("intel on the map", SideQuest_SupplyBlocked("sd_doomsday", true, false));
	AssertFalse("payload", SideQuest_SupplyBlocked("pl_badwater", false, false));
	AssertFalse("ctf only at the start", SideQuest_SupplyBlocked("koth_ctf_test", false, false));
	AssertFalse("MvM bomb is not intel", SideQuest_SupplyBlocked("mvm_decoy", true, true));
	AssertTrue("MvM on a ctf_ map", SideQuest_SupplyBlocked("ctf_mvm_test", true, true));
}

void Test_SupplyWithin()
{
	float center[3] = { 100.0, 100.0, 0.0 };
	float near[3] = { 130.0, 140.0, 10.0 };
	float edge[3] = { 164.0, 100.0, 0.0 };
	float far[3] = { 165.0, 100.0, 0.0 };
	float above[3] = { 100.0, 100.0, 73.0 };
	float below[3] = { 100.0, 100.0, -72.0 };
	AssertTrue("near", SideQuest_SupplyWithin(near, center, 64.0, 72.0));
	AssertTrue("on the edge", SideQuest_SupplyWithin(edge, center, 64.0, 72.0));
	AssertFalse("too far", SideQuest_SupplyWithin(far, center, 64.0, 72.0));
	AssertFalse("too high", SideQuest_SupplyWithin(above, center, 64.0, 72.0));
	AssertTrue("just below", SideQuest_SupplyWithin(below, center, 64.0, 72.0));
	AssertTrue("same spot", SideQuest_SupplyWithin(center, center, 0.0, 0.0));
}

void Test_SupplyCanPick()
{
	float spot[3] = { 0.0, 0.0, 0.0 };
	float close[3] = { 40.0, 40.0, 20.0 };
	float away[3] = { 60.0, 60.0, 0.0 };
	AssertTrue("teammate on it", SideQuest_SupplyCanPick(3, 3, true, close, spot));
	AssertFalse("dead", SideQuest_SupplyCanPick(3, 3, false, close, spot));
	AssertFalse("enemy", SideQuest_SupplyCanPick(2, 3, true, close, spot));
	AssertFalse("out of reach", SideQuest_SupplyCanPick(3, 3, true, away, spot));
}

void Test_SupplyGroundLeft()
{
	AssertTrue("not dropped", SideQuest_SupplyGroundLeft(0.0, 500.0) == SQ_SUPPLY_GROUND);
	AssertTrue("just dropped", SideQuest_SupplyGroundLeft(100.0, 100.0) == SQ_SUPPLY_GROUND);
	AssertTrue("5 s on the ground", SideQuest_SupplyGroundLeft(100.0, 105.0) == SQ_SUPPLY_GROUND - 5.0);
	AssertTrue("time is up", SideQuest_SupplyGroundLeft(100.0, 100.0 + SQ_SUPPLY_GROUND) == 0.0);
	AssertTrue("never below 0", SideQuest_SupplyGroundLeft(100.0, 200.0) == 0.0);
}

void Test_SupplyResult()
{
	AssertEq("running", SideQuest_SupplyResult(false, SQ_SUPPLY_GROUND, false), 0);
	AssertEq("dropped, still time", SideQuest_SupplyResult(false, 3.0, false), 0);
	AssertEq("delivered", SideQuest_SupplyResult(true, SQ_SUPPLY_GROUND, false), 1);
	AssertEq("delivered on the last tick", SideQuest_SupplyResult(true, SQ_SUPPLY_GROUND, true), 1);
	AssertEq("left on the ground", SideQuest_SupplyResult(false, 0.0, false), -1);
	AssertEq("clock ran out", SideQuest_SupplyResult(false, SQ_SUPPLY_GROUND, true), -1);
}

void Test_SupplyProgress()
{
	AssertTrue("at the pickup", SideQuest_SupplyProgress(2000.0, 2000.0) == 0.0);
	AssertTrue("half way", SideQuest_SupplyProgress(2000.0, 1000.0) == 1000.0);
	AssertTrue("at the zone", SideQuest_SupplyProgress(2000.0, 0.0) == 2000.0);
	AssertTrue("run the wrong way", SideQuest_SupplyProgress(2000.0, 2600.0) == 0.0);
	AssertTrue("never past the goal", SideQuest_SupplyProgress(2000.0, -5.0) == 2000.0);
}

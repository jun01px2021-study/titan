// Tests of the last stand side quest's rules (titan-missions/sidequest-laststand-rules.sp,
// #1187): who may be marked, the AFK check, the pick and the result.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-laststand-rules.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions last stand",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-laststand-rules.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sq-laststand");
	Tests_Run("SideQuest_LastStandIdle", Test_Idle);
	Tests_Run("SideQuest_LastStandPickable", Test_Pickable);
	Tests_Run("SideQuest_LastStandPick", Test_Pick);
	Tests_Run("SideQuest_LastStandResult", Test_Result);
	Tests_Run("kind id", Test_KindId);
	Tests_End();
}

void Test_Idle()
{
	AssertTrue("never seen", SideQuest_LastStandIdle(100.0, 0.0, 30.0));
	AssertFalse("moved just now", SideQuest_LastStandIdle(100.0, 99.0, 30.0));
	AssertFalse("29 s still", SideQuest_LastStandIdle(100.0, 71.0, 30.0));
	AssertTrue("30 s still", SideQuest_LastStandIdle(100.0, 70.0, 30.0));
}

void Test_Pickable()
{
	AssertTrue("alive and active", SideQuest_LastStandPickable(true, false, false));
	AssertFalse("dead", SideQuest_LastStandPickable(false, false, false));
	AssertFalse("AFK", SideQuest_LastStandPickable(true, true, false));
	AssertFalse("in spawn", SideQuest_LastStandPickable(true, false, true));
}

void Test_Pick()
{
	int candidates[3] = { 4, 7, 9 };
	AssertEq("none", SideQuest_LastStandPick(candidates, 0, 5), 0);
	AssertEq("first", SideQuest_LastStandPick(candidates, 3, 0), 4);
	AssertEq("wraps", SideQuest_LastStandPick(candidates, 3, 5), 9);
	AssertEq("negative roll", SideQuest_LastStandPick(candidates, 3, -1), 7);
	AssertEq("only one", SideQuest_LastStandPick(candidates, 1, 1234), 4);
}

void Test_Result()
{
	AssertEq("running", SideQuest_LastStandResult(true, false, false), 0);
	AssertEq("survived", SideQuest_LastStandResult(true, false, true), 1);
	AssertEq("died", SideQuest_LastStandResult(true, true, false), -1);
	AssertEq("died at the bell", SideQuest_LastStandResult(false, true, true), -1);
	AssertEq("down", SideQuest_LastStandResult(false, false, false), -1);
}

void Test_KindId()
{
	AssertEq("id", SideQuest_KindFromId("laststand"), SQ_KIND_LASTSTAND);
	AssertFalse("not MvM only", SideQuest_MvMOnly(SQ_KIND_LASTSTAND));
}

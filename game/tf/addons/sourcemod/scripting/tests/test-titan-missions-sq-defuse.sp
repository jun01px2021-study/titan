// Tests of the defuse the bomb rules (titan-missions/sidequest-defuse-rules.sp,
// #1180): the defuse length, the defusers' speed, the defuse step (enemies
// pause it, an empty zone lets it slip), the result and the bomb's beeps.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-defuse-rules.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions defuse the bomb",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-defuse-rules.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sq-defuse");
	Tests_Run("SideQuest_DefuseKind", Test_DefuseKind);
	Tests_Run("SideQuest_DefuseHold", Test_DefuseHold);
	Tests_Run("SideQuest_DefuseRate", Test_DefuseRate);
	Tests_Run("SideQuest_DefuseStep", Test_DefuseStep);
	Tests_Run("SideQuest_DefuseResult", Test_DefuseResult);
	Tests_Run("SideQuest_DefuseBeeps", Test_DefuseBeeps);
	Tests_End();
}

void Test_DefuseKind()
{
	AssertEq("id", SideQuest_KindFromId("defuse"), SQ_KIND_DEFUSE);
	AssertFalse("not MvM only", SideQuest_MvMOnly(SQ_KIND_DEFUSE));
}

void Test_DefuseHold()
{
	AssertTrue("one human", SideQuest_DefuseHold(1) == SQ_DEFUSE_HOLD);
	AssertTrue("no humans", SideQuest_DefuseHold(0) == SQ_DEFUSE_HOLD);
	AssertTrue("four humans", SideQuest_DefuseHold(4) == SQ_DEFUSE_HOLD);
	AssertTrue("six humans", SideQuest_DefuseHold(6) == SQ_DEFUSE_HOLD + 2.0);
	AssertTrue("capped", SideQuest_DefuseHold(40) == SQ_DEFUSE_HOLD_MOST);
}

void Test_DefuseRate()
{
	AssertTrue("nobody", SideQuest_DefuseRate(0) == 0.0);
	AssertTrue("negative", SideQuest_DefuseRate(-1) == 0.0);
	AssertTrue("alone", SideQuest_DefuseRate(1) == 1.0);
	AssertTrue("two", SideQuest_DefuseRate(2) == 1.5);
	AssertTrue("three", SideQuest_DefuseRate(3) == SQ_DEFUSE_RATE_MOST);
	AssertTrue("eight capped", SideQuest_DefuseRate(8) == SQ_DEFUSE_RATE_MOST);
}

void Test_DefuseStep()
{
	AssertTrue("one defuser", SideQuest_DefuseStep(1.0, 15.0, 1, 0, 0.5) == 1.5);
	AssertTrue("two defusers", SideQuest_DefuseStep(1.0, 15.0, 2, 0, 0.5) == 1.75);
	AssertTrue("enemy pauses", SideQuest_DefuseStep(1.0, 15.0, 2, 1, 0.5) == 1.0);
	AssertTrue("enemy alone pauses", SideQuest_DefuseStep(1.0, 15.0, 0, 1, 0.5) == 1.0);
	AssertTrue("empty slips", SideQuest_DefuseStep(1.0, 15.0, 0, 0, 0.5) == 0.75);
	AssertTrue("never below 0", SideQuest_DefuseStep(0.1, 15.0, 0, 0, 0.5) == 0.0);
	AssertTrue("never past the goal", SideQuest_DefuseStep(14.75, 15.0, 3, 0, 0.5) == 15.0);
}

void Test_DefuseResult()
{
	AssertEq("running", SideQuest_DefuseResult(5.0, 15.0, false), 0);
	AssertEq("defused", SideQuest_DefuseResult(15.0, 15.0, false), 1);
	AssertEq("blows up", SideQuest_DefuseResult(14.5, 15.0, true), -1);
	AssertEq("full bar on the last tick wins", SideQuest_DefuseResult(15.0, 15.0, true), 1);
	AssertEq("no goal never wins", SideQuest_DefuseResult(0.0, 0.0, false), 0);
}

void Test_DefuseBeeps()
{
	AssertTrue("every 2 s", SideQuest_DefuseBeeps(30, 4));
	AssertFalse("between", SideQuest_DefuseBeeps(30, 5));
	AssertTrue("last seconds", SideQuest_DefuseBeeps(SQ_DEFUSE_BEEP_FAST, 5));
	AssertTrue("at 0", SideQuest_DefuseBeeps(0, 1));
}

// Tests of the capture side quest as a TF2 control point
// (titan-missions/sidequest-capture-rules.sp, #1277): the capture speed by
// cappers, the percent step (capture, contested, blocked, empty revert) and
// the state for the status line. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-capture-rules.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions capture point",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-capture-rules.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sidequests-capture");
	Tests_Run("SideQuest_CaptureRate", Test_CaptureRate);
	Tests_Run("SideQuest_CapturePercentStep", Test_CapturePercentStep);
	Tests_Run("SideQuest_CaptureState", Test_CaptureState);
	Tests_End();
}

static bool Near(float a, float b)
{
	return FloatAbs(a - b) < 0.001;
}

void Test_CaptureRate()
{
	AssertTrue("nobody", Near(SideQuest_CaptureRate(0), 0.0));
	AssertTrue("one", Near(SideQuest_CaptureRate(1), 1.0));
	AssertTrue("two", Near(SideQuest_CaptureRate(2), 1.5));
	AssertTrue("three", Near(SideQuest_CaptureRate(3), 1.8333));
	AssertTrue("capped", Near(SideQuest_CaptureRate(20), SideQuest_CaptureRate(SQ_CAPTURE_MOST_CAPPERS)));
}

void Test_CapturePercentStep()
{
	AssertTrue("one capper, 25 s", Near(SideQuest_CapturePercentStep(0.0, 1, 0, 25.0, 0.5), 2.0));
	AssertTrue("two cappers faster", Near(SideQuest_CapturePercentStep(0.0, 2, 0, 25.0, 0.5), 3.0));
	AssertTrue("contested pauses", Near(SideQuest_CapturePercentStep(40.0, 3, 1, 25.0, 0.5), 40.0));
	AssertTrue("enemy reverts", Near(SideQuest_CapturePercentStep(40.0, 0, 1, 25.0, 0.5), 38.0));
	AssertTrue("empty reverts slowly", Near(SideQuest_CapturePercentStep(40.0, 0, 0, 25.0, 9.0), 30.0));
	AssertTrue("never above 100", Near(SideQuest_CapturePercentStep(99.5, 4, 0, 25.0, 0.5), 100.0));
	AssertTrue("never below 0", Near(SideQuest_CapturePercentStep(0.2, 0, 0, 25.0, 0.5), 0.0));
}

void Test_CaptureState()
{
	AssertEq("capturing", SideQuest_CaptureState(10.0, 1, 0), 1);
	AssertEq("contested", SideQuest_CaptureState(10.0, 1, 2), 0);
	AssertEq("reverting", SideQuest_CaptureState(10.0, 0, 2), -1);
	AssertEq("left", SideQuest_CaptureState(10.0, 0, 0), -1);
	AssertEq("idle", SideQuest_CaptureState(0.0, 0, 0), -2);
}

// Tests of who counts and when items work in Slender Fortress
// (include/titan/slender.inc, #1731, #1732).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/slender>

#include "harness.sp"

public Plugin myinfo =
{
	name = "Titan tests: Slender",
	author = "Titan",
	description = "SourceMod tests of titan/slender.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public APLRes AskPluginLoad2(Handle myself, bool late, char[] error, int errMax)
{
	TitanSlender_MarkOptional();
	return APLRes_Success;
}

public void OnPluginStart()
{
	Tests_Begin("titan-slender");
	Tests_Run("TitanSlender_RoundRuns", Test_RoundRuns);
	Tests_Run("TitanSlender_Counts", Test_Counts);
	Tests_Run("TitanSlender_GoalCode", Test_GoalCode);
	Tests_Run("without the mode's plugin", Test_NoMode);
	Tests_End();
}

void Test_RoundRuns()
{
	AssertFalse("invalid", TitanSlender_RoundRuns(TitanSlender_Invalid));
	AssertFalse("waiting for players", TitanSlender_RoundRuns(TitanSlender_Waiting));
	AssertFalse("intro", TitanSlender_RoundRuns(TitanSlender_Intro));
	AssertTrue("grace", TitanSlender_RoundRuns(TitanSlender_Grace));
	AssertTrue("active", TitanSlender_RoundRuns(TitanSlender_Active));
	AssertTrue("escape", TitanSlender_RoundRuns(TitanSlender_Escape));
	AssertFalse("outro", TitanSlender_RoundRuns(TitanSlender_Outro));
	char name[16];
	TitanSlender_RoundName(TitanSlender_Active, name, sizeof(name));
	AssertStrEq("name", name, "active");
}

void Test_Counts()
{
	AssertTrue("in the round", TitanSlender_Counts(true, false, false, false, false));
	AssertTrue("escaped, a ghost on RED", TitanSlender_Counts(true, false, true, false, true));
	AssertFalse("on BLU", TitanSlender_Counts(false, true, false, false, false));
	AssertFalse("caught, not moved yet", TitanSlender_Counts(true, true, false, false, false));
	AssertFalse("ghost", TitanSlender_Counts(true, false, true, false, false));
	AssertFalse("proxy", TitanSlender_Counts(true, false, false, true, false));
}

void Test_GoalCode()
{
	AssertTrue("pages", TitanSlender_GoalCode("sf_finditem"));
	AssertTrue("escape", TitanSlender_GoalCode("sf_escape"));
	AssertTrue("survive", TitanSlender_GoalCode("win_round"));
	AssertFalse("kills", TitanSlender_GoalCode("kill"));
	AssertFalse("points", TitanSlender_GoalCode("capture"));
	AssertFalse("XP", TitanSlender_GoalCode("earn_xp"));
}

void Test_NoMode()
{
	AssertFalse("not running", TitanSlender_IsRunning());
	AssertTrue("no round", TitanSlender_Round() == TitanSlender_Invalid);
}

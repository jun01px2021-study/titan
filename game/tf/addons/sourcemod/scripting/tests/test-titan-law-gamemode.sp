// Tests of a rule's game modes against the server's names
// (include/titan/law/gamemode.inc): a rule for x1000 servers counts there and
// nowhere else (#1773).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/law/filter>
#include <titan/law/gamemode>

#include "harness.sp"

public Plugin myinfo =
{
	name = "Titan tests: a rule's game modes",
	author = "Titan",
	description = "SourceMod tests of titan/law/gamemode.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-law-gamemode");
	Tests_Run("x1000 servers", Test_X1000);
	Tests_Run("Machine Attacks", Test_MachineAttacks);
	Tests_Run("on hold", Test_OnHold);
	Tests_End();
}

void Test_X1000()
{
	AssertTrue("the x1000 server", Law_GamemodeRuleMatches("*x1000", "x1000"));
	AssertTrue("a mode with x1000", Law_GamemodeRuleMatches("*x1000", "Orange x1000"));
	AssertTrue("with the detected mode", Law_GamemodeRuleMatches("*x1000", "MvM x1000|MvM"));
	AssertFalse("an x10 server", Law_GamemodeRuleMatches("*x1000", "Orange x10"));
	AssertFalse("a normal server", Law_GamemodeRuleMatches("*x1000", "Orange"));
}

void Test_MachineAttacks()
{
	AssertTrue("its own name", Law_GamemodeRuleMatches("*machine attacks", "Machine Attacks"));
	AssertFalse("MvM", Law_GamemodeRuleMatches("*machine attacks", "MvM"));
}

void Test_OnHold()
{
	AssertFalse("counts on no server", Law_GamemodeRuleMatches("paused", "MvM x1000|MvM"));
}

// Tests of titan-server/freezes-pure.sp (#2505): which gap between two frames gets a log line, and what came before it.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-server/freezes-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-server freezes",
	author = "Titan",
	description = "SourceMod tests of titan-server/freezes-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-server-freezes");
	Tests_Run("Freeze_Is", Test_Is);
	Tests_Run("Freeze_Before", Test_Before);
	Tests_End();
}

void Test_Is()
{
	AssertTrue("100 ms with a player", Freeze_Is(100, 60.0, 1));
	AssertFalse("99 ms", Freeze_Is(99, 60.0, 1));
	AssertFalse("nobody on", Freeze_Is(500, 60.0, 0));
	AssertFalse("the map still starts", Freeze_Is(500, 9.0, 12));
	AssertTrue("the map has started", Freeze_Is(500, 10.0, 12));
}

void Test_Before()
{
	char text[64];
	Freeze_Before("wave start", 0.26, text, sizeof(text));
	AssertStrEq("an event just before", text, "wave start 0.3 s before");
	Freeze_Before("wave start", 6.0, text, sizeof(text));
	AssertStrEq("too long ago", text, "nothing noted");
	Freeze_Before("", 1.0, text, sizeof(text));
	AssertStrEq("no event on this map", text, "nothing noted");
}

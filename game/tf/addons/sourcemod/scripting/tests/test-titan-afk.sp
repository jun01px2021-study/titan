// Tests of the vote counting without AFK players (include/titan/afk.inc, #1408).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#undef REQUIRE_PLUGIN
#include <titan/afk>
#define REQUIRE_PLUGIN

#include "harness.sp"

public Plugin myinfo =
{
	name = "Titan tests: AFK votes",
	author = "Titan",
	description = "SourceMod tests of titan/afk.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-afk");
	Tests_Run("TitanAfk_Needed", Test_Needed);
	Tests_Run("TitanAfk_Met", Test_Met);
	Tests_End();
}

void Test_Needed()
{
	AssertTrue("10 active at half", TitanAfk_Needed(10, 0.5) == 5);
	AssertTrue("4 of them went AFK", TitanAfk_Needed(6, 0.5) == 3);
	AssertTrue("rounds up", TitanAfk_Needed(5, 0.6) == 3);
	AssertTrue("one active player", TitanAfk_Needed(1, 0.5) == 1);
	AssertTrue("everybody AFK", TitanAfk_Needed(0, 0.5) == 0);
}

void Test_Met()
{
	AssertFalse("3 of 5", TitanAfk_Met(3, TitanAfk_Needed(10, 0.5)));
	AssertTrue("the same 3 once 4 are AFK", TitanAfk_Met(3, TitanAfk_Needed(6, 0.5)));
	AssertFalse("no votes, one active", TitanAfk_Met(0, TitanAfk_Needed(1, 0.5)));
	AssertFalse("everybody AFK, no votes", TitanAfk_Met(0, TitanAfk_Needed(0, 0.5)));
	AssertFalse("everybody AFK, votes cast before", TitanAfk_Met(4, TitanAfk_Needed(0, 0.5)));
}

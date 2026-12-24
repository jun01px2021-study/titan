// Tests of the pure rules of titan-mvm's sentry refill (titan-mvm/sentry-refill-pure.sp, #1929): how
// much a dispenser gives a sentry each time, and that it never goes past what the sentry holds.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/sentry-refill-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm sentry refill",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/sentry-refill-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-sentry-refill");
	Tests_Run("what a dispenser gives", Test_Gives);
	Tests_Run("what a sentry holds", Test_Holds);
	Tests_Run("the ammo after it", Test_After);
	Tests_End();
}

void Test_Gives()
{
	AssertEq("shells, level 1", Refill_Shells(1), 10);
	AssertEq("shells, level 3", Refill_Shells(3), 30);
	AssertEq("shells, a level TF2 does not have", Refill_Shells(9), 30);
	AssertEq("shells, no level", Refill_Shells(0), 10);
	AssertEq("rockets, level 2 sentry", Refill_Rockets(2), 0);
	AssertEq("rockets, level 3 sentry", Refill_Rockets(3), 1);
}

void Test_Holds()
{
	AssertEq("TF2's own, level 1", Refill_StockShells(1), 150);
	AssertEq("TF2's own, level 3", Refill_StockShells(3), 200);
	AssertEq("an ammo upgrade", Refill_Max(400, 200), 400);
	AssertEq("nothing read", Refill_Max(0, 200), 200);
	AssertEq("a negative number", Refill_Max(-5, 20), 20);
	AssertEq("a number that cannot be right", Refill_Max(1078530011, 20), 20);
}

void Test_After()
{
	AssertEq("an empty sentry", Refill_After(0, 200, 30), 30);
	AssertEq("almost full", Refill_After(195, 200, 30), 200);
	AssertEq("full", Refill_After(20, 20, 1), 20);
	AssertEq("over full stays", Refill_After(250, 200, 30), 250);
	AssertEq("nothing to add", Refill_After(5, 20, 0), 5);
}

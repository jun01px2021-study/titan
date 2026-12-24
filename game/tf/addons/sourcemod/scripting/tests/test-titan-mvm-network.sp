// Tests of the pure rules of the network's Overcharge Storms (titan-mvm/charge-network-pure.sp, #1973):
// which Storm runs and which is next, the chat lines before it, the countdown, a cancelled Storm, and
// the count of special robots. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/charge-network-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm network Storms",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/charge-network-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-network");
	Tests_Run("NetStorm_Running", Test_Running);
	Tests_Run("NetStorm_Next", Test_Next);
	Tests_Run("NetStorm_Notice", Test_Notice);
	Tests_Run("NetStorm_Minutes", Test_Minutes);
	Tests_Run("NetStorm_Clock", Test_Clock);
	Tests_Run("NetStorm_IsCancelled", Test_Cancelled);
	Tests_Run("NetStorm_Counted", Test_Counted);
	Tests_Run("NetStorm_Count", Test_Count);
	Tests_End();
}

void Test_Running()
{
	int starts[] = { 1000, 3000 };
	int ends[] = { 1900, 3900 };
	AssertEq("before the first", NetStorm_Running(starts, ends, 2, 999), -1);
	AssertEq("its first second", NetStorm_Running(starts, ends, 2, 1000), 0);
	AssertEq("its last second", NetStorm_Running(starts, ends, 2, 1899), 0);
	AssertEq("its end is out", NetStorm_Running(starts, ends, 2, 1900), -1);
	AssertEq("the second", NetStorm_Running(starts, ends, 2, 3500), 1);
	AssertEq("an empty plan", NetStorm_Running(starts, ends, 0, 1000), -1);
}

void Test_Next()
{
	int starts[] = { 3000, 1000 };
	AssertEq("the soonest, in any order", NetStorm_Next(starts, 2, 500), 1);
	AssertEq("one that starts now is not next", NetStorm_Next(starts, 2, 1000), 0);
	AssertEq("none left", NetStorm_Next(starts, 2, 3000), -1);
	AssertEq("an empty plan", NetStorm_Next(starts, 0, 500), -1);
}

void Test_Notice()
{
	AssertEq("too early", NetStorm_Notice(601), 0);
	AssertEq("10 min", NetStorm_Notice(600), 1);
	AssertEq("a late look", NetStorm_Notice(61), 1);
	AssertEq("1 min", NetStorm_Notice(60), 2);
	AssertEq("a second", NetStorm_Notice(1), 2);
	AssertEq("it starts", NetStorm_Notice(0), 0);
}

void Test_Minutes()
{
	AssertEq("15 min", NetStorm_Minutes(900), 15);
	AssertEq("rounded up", NetStorm_Minutes(541), 10);
	AssertEq("a minute", NetStorm_Minutes(60), 1);
	AssertEq("never 0", NetStorm_Minutes(0), 1);
}

void Test_Clock()
{
	char text[16];
	NetStorm_Clock(725, text, sizeof(text));
	AssertStrEq("12:05", text, "12:05");
	NetStorm_Clock(9, text, sizeof(text));
	AssertStrEq("0:09", text, "0:09");
	NetStorm_Clock(-3, text, sizeof(text));
	AssertStrEq("never below 0", text, "0:00");
}

void Test_Cancelled()
{
	AssertFalse("on time", NetStorm_IsCancelled(1900, 1900));
	AssertFalse("late, after a map change", NetStorm_IsCancelled(1900, 1930));
	AssertFalse("a clock a little off", NetStorm_IsCancelled(1900, 1895));
	AssertTrue("cancelled", NetStorm_IsCancelled(1900, 1500));
}

void Test_Counted()
{
	AssertEq("the whole window", NetStorm_Counted(10000, 500, 900), 900);
	AssertEq("loaded 4 min before", NetStorm_Counted(10000, 9760, 900), 240);
	AssertEq("loaded in the Storm", NetStorm_Counted(10000, 10100, 900), 0);
}

void Test_Count()
{
	int stamps[10], counts[10];
	NetStorm_CountAdd(stamps, counts, 10, 100);
	NetStorm_CountAdd(stamps, counts, 10, 100);
	NetStorm_CountAdd(stamps, counts, 10, 105);
	AssertEq("both seconds", NetStorm_CountSum(stamps, counts, 10, 100, 106), 3);
	AssertEq("the end is out", NetStorm_CountSum(stamps, counts, 10, 100, 105), 2);
	AssertEq("the start is in", NetStorm_CountSum(stamps, counts, 10, 105, 106), 1);
	NetStorm_CountAdd(stamps, counts, 10, 110);
	AssertEq("a second 10 later takes the place", NetStorm_CountSum(stamps, counts, 10, 100, 111), 2);
}

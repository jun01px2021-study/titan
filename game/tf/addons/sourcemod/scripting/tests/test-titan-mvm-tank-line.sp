// Tests of the chat line for new tanks (titan-mvm/tank-line-pure.sp, #1694): which tanks share a
// line, when it is due, the number of a tank, and the words in chat and in the HUD.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/common/number>

#include "harness.sp"
#include "../titan-mvm/tank-line-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm tank line",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/tank-line-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-tank-line");
	Tests_Run("TankLine_Waits", Test_Waits);
	Tests_Run("TankLine_Settled", Test_Settled);
	Tests_Run("TankLine_Number", Test_Number);
	Tests_Run("TankLine_Add", Test_Add);
	Tests_Run("TankLine_Chat", Test_Chat);
	Tests_Run("TankLine_Hud", Test_Hud);
	Tests_End();
}

void Test_Waits()
{
	AssertFalse("one tank, or more in one moment: said on time", TankLine_Waits(100.0, 100.0, 101.1));
	AssertTrue("another half a second later: wait for it", TankLine_Waits(100.0, 100.5, 101.1));
	AssertFalse("then both", TankLine_Waits(100.0, 100.5, 101.6));
	AssertFalse("a tank every half second: not held back for ever", TankLine_Waits(100.0, 103.0, 103.1));
}

void Test_Settled()
{
	AssertTrue("at its own timer", TankLine_Settled(100.0, 101.1));
	AssertFalse("just spawned: next line", TankLine_Settled(103.0, 103.1));
}

void Test_Number()
{
	AssertEq("untouched", TankLine_Number(85000, 85000), 85000);
	AssertEq("hit before the line", TankLine_Number(84000, 85000), 85000);
	AssertEq("a map gave it more than its maximum", TankLine_Number(90000, 85000), 90000);
}

void Test_Add()
{
	int count = 0;
	int low = 0;
	int high = 0;
	TankLine_Add(60000, count, low, high);
	AssertEq("one: low", low, 60000);
	AssertEq("one: high", high, 60000);
	TankLine_Add(85000, count, low, high);
	TankLine_Add(20000, count, low, high);
	AssertEq("three", count, 3);
	AssertEq("three: low", low, 20000);
	AssertEq("three: high", high, 85000);
}

static void AssertChat(const char[] name, int count, int low, int high, const char[] want)
{
	char line[192];
	TankLine_Chat(count, low, high, "", "", line, sizeof(line));
	AssertStrEq(name, line, want);
}

void Test_Chat()
{
	AssertChat("one", 1, 85000, 85000, "Tank incoming: 85,000 health");
	AssertChat("two alike", 2, 85000, 85000, "2 Tanks incoming: 85,000 health each");
	AssertChat("two that differ", 2, 60000, 85000, "2 Tanks incoming: 60,000 and 85,000 health");
	AssertChat("three that differ", 3, 20000, 85000, "3 Tanks incoming: 20,000 to 85,000 health each");
	AssertChat("the most health", 1, 100000000, 100000000, "Tank incoming: 100,000,000 health");
	AssertChat("under a thousand", 1, 900, 900, "Tank incoming: 900 health");
	char line[192];
	TankLine_Chat(2, 5000, 5000, "<", ">", line, sizeof(line));
	AssertStrEq("the colour ends before the number", line, "<2 Tanks incoming>: 5,000 health each");
}

void Test_Hud()
{
	char line[192];
	TankLine_Hud(1, 85000, 85000, line, sizeof(line));
	AssertStrEq("one", line, "Tank Inbound: 85,000 HP");
	TankLine_Hud(2, 85000, 85000, line, sizeof(line));
	AssertStrEq("two", line, "2 Tanks Inbound: 85,000 HP each");
}

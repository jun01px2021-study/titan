// Tests of the pure rules of titan-mvm's tank watch (titan-mvm/tank-stuck-pure.sp, #1853): a tank
// that is stuck, off its path or falling goes; one that deploys, is held on purpose or is slow is
// left alone. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/tank-stuck-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm stuck tanks",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/tank-stuck-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-tank-stuck");
	Tests_Run("a stuck tank", Test_Stuck);
	Tests_Run("a slow tank", Test_Slow);
	Tests_Run("a tank off its path", Test_OffPath);
	Tests_Run("a falling tank", Test_Falling);
	Tests_Run("a tank that deploys", Test_Deploying);
	Tests_Run("a tank held on purpose", Test_Held);
	Tests_Run("the drain", Test_Drain);
	Tests_Run("the chat line", Test_Chat);
	Tests_End();
}

/** The reason of a tank that is only judged by whether it moves. */
int StandsFor(int windows, bool blocked)
{
	return TankStuck_Reason(false, 0, 0, windows, blocked);
}

void Test_Stuck()
{
	float way = TankStuck_Way(75.0, TANKSTUCK_WINDOW);
	AssertFalse("10 s at speed 75 and 20 units further", TankStuck_Moves(20.0, way));
	AssertTrue("10 s at speed 75 and 700 units further", TankStuck_Moves(700.0, way));
	AssertFalse("speed 750, circles a point it cannot reach", TankStuck_Moves(400.0, TankStuck_Way(750.0, TANKSTUCK_WINDOW)));
	AssertTrue("speed 100000, still getting up to speed", TankStuck_Moves(2500.0, TankStuck_Way(100000.0, TANKSTUCK_WINDOW)));
	AssertEq("got somewhere", StandsFor(0, false), TANKSTUCK_NONE);
	AssertEq("got nowhere for 10 s", StandsFor(1, false), TANKSTUCK_STILL);
	AssertEq("a door in its way for 50 s", StandsFor(5, true), TANKSTUCK_NONE);
	AssertEq("a door in its way for a minute", StandsFor(6, true), TANKSTUCK_STILL);
}

void Test_Slow()
{
	AssertTrue("speed 5, 50 units in 10 s", TankStuck_Moves(50.0, TankStuck_Way(5.0, TANKSTUCK_WINDOW)));
	AssertTrue("speed 1, 10 units in 10 s", TankStuck_Moves(10.0, TankStuck_Way(1.0, TANKSTUCK_WINDOW)));
	AssertTrue("speed 25 uphill", TankStuck_Moves(150.0, TankStuck_Way(25.0, TANKSTUCK_WINDOW)));
}

void Test_OffPath()
{
	float a[3] = { 1520.0, 36.0, -421.0 };
	float b[3] = { 1520.0, 1036.0, -221.0 };
	float at[3] = { 1620.0, 536.0, -321.0 };
	float near[3];
	AssertTrue("100 units beside the middle", FloatAbs(TankStuck_Beside(at, a, b, near) - 100.0) < 0.1);
	AssertTrue("the path's height there", FloatAbs(near[2] + 321.0) < 0.1);
	at[1] = 1436.0;
	at[0] = 1820.0;
	AssertTrue("past the end: from the end", FloatAbs(TankStuck_Beside(at, a, b, near) - 500.0) < 0.1);
	AssertTrue("a path piece without length", FloatAbs(TankStuck_Beside(at, b, b, near) - 500.0) < 0.1);
	AssertTrue("in the pit beside the path", TankStuck_Below(-626.0, -321.0, -330.0));
	AssertFalse("on the path", TankStuck_Below(-321.0, -321.0, -330.0));
	AssertFalse("in a dip of the ground between two nodes", TankStuck_Below(-560.0, -321.0, -560.0));
	AssertEq("4 s off its path", TankStuck_Reason(false, 0, 4, 0, false), TANKSTUCK_NONE);
	AssertEq("5 s off its path", TankStuck_Reason(false, 0, 5, 0, false), TANKSTUCK_OFF);
}

void Test_Falling()
{
	AssertTrue("400 units down in a second", TankStuck_Falls(400.0, 75.0));
	AssertFalse("down a slope", TankStuck_Falls(50.0, 75.0));
	AssertFalse("a fast one down a slope", TankStuck_Falls(400.0, 750.0));
	AssertEq("dropped to its path by the map", TankStuck_Reason(false, 2, 0, 0, false), TANKSTUCK_NONE);
	AssertEq("falls for 3 s", TankStuck_Reason(false, 3, 0, 0, false), TANKSTUCK_FELL);
	AssertEq("out of the world", TankStuck_Reason(true, 0, 0, 0, false), TANKSTUCK_OUT);
}

void Test_Deploying()
{
	AssertTrue("deploys", TankStuck_Held(true, 75.0, false, true));
	AssertTrue("a slow one stands at the end", TankStuck_EndReach(75.0) == TANKSTUCK_END);
	AssertTrue("a fast one rolls on", TankStuck_EndReach(400.0) == 200.0);
	AssertTrue("but not across the map", TankStuck_EndReach(100000.0) == 250.0);
}

void Test_Held()
{
	AssertFalse("drives", TankStuck_Held(true, 75.0, false, false));
	AssertTrue("switched off by the map", TankStuck_Held(false, 75.0, false, false));
	AssertTrue("stopped by the mission", TankStuck_Held(true, 0.0, false, false));
	AssertTrue("carried by the map", TankStuck_Held(true, 75.0, true, false));
}

void Test_Drain()
{
	AssertEq("the first second", TankStuck_Left(51480, 1), 47190);
	AssertEq("half way", TankStuck_Left(51480, 6), 25740);
	AssertEq("the end: 1, the kill comes next", TankStuck_Left(51480, 12), 1);
	AssertEq("little health", TankStuck_Left(3, 11), 1);
	AssertTrue("between 10 and 15 seconds", TANKSTUCK_DRAIN >= 10 && TANKSTUCK_DRAIN <= 15);
	AssertFalse("drives again for 2 s", TankStuck_Spared(2, false));
	AssertTrue("drives again for 3 s", TankStuck_Spared(3, false));
	AssertFalse("stuck a second time", TankStuck_Spared(3, true));
}

void Test_Chat()
{
	char line[192];
	TankStuck_Chat(1, TANKSTUCK_STILL, "", "", line, sizeof(line));
	AssertStrEq("one stuck", line, "A Tank is stuck. Its health runs out in 12 seconds.");
	TankStuck_Chat(3, TANKSTUCK_OFF, "<", ">", line, sizeof(line));
	AssertStrEq("three off their path", line, "<3 Tanks> left their path. Their health runs out in 12 seconds.");
	TankStuck_Chat(1, TANKSTUCK_FELL, "", "", line, sizeof(line));
	AssertStrEq("one falls", line, "A Tank left its path. Its health runs out in 12 seconds.");
	TankStuck_Chat(1, TANKSTUCK_OUT, "", "", line, sizeof(line));
	AssertStrEq("one out of the map", line, "A Tank fell out of the map and is gone.");
}

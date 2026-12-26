// Tests of titan-server/navmarker.sp (#2465): TF2's search counter is found in the server and moves to the upper half.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-server/navmarker.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-server route searches",
	author = "Titan",
	description = "SourceMod tests of titan-server/navmarker.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-server-navmarker");
	Tests_Run("The counter is found and raised", Test_Separate);
	Tests_Run("NavMarker_Raise", Test_Raise);
	Tests_End();
}

void Test_Separate()
{
	NavMarker_Separate();
	AssertTrue("the server has the counter", g_pNavMarker != Address_Null);
	AssertTrue("it is in the upper half", (LoadFromAddress(g_pNavMarker, NumberType_Int32) & NAVMARKER_UPPER_HALF) != 0);
}

void Test_Raise()
{
	int live = LoadFromAddress(g_pNavMarker, NumberType_Int32);
	StoreToAddress(g_pNavMarker, 5, NumberType_Int32, false); // as on a fresh server
	bool moved = NavMarker_Raise();
	int raised = LoadFromAddress(g_pNavMarker, NumberType_Int32);
	bool again = NavMarker_Raise();
	StoreToAddress(g_pNavMarker, live, NumberType_Int32, false);
	AssertTrue("a low counter moves", moved);
	AssertEq("it keeps its count", raised, NAVMARKER_UPPER_HALF | 5);
	AssertFalse("a raised counter stays", again);
}

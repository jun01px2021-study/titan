// Tests of when an AFK player is offered a busier server (titan-hop/afk_pure.sp, #181).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-hop/afk_pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-hop",
	author = "Titan",
	description = "SourceMod tests of the pure files of titan-hop",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-hop");
	Tests_Run("AfkOffer_IsQuiet", Test_IsQuiet);
	Tests_Run("AfkOffer_IsBusier", Test_IsBusier);
	Tests_End();
}

void Test_IsQuiet()
{
	AssertTrue("nobody but AFK players", AfkOffer_IsQuiet(0, 3));
	AssertTrue("at the limit", AfkOffer_IsQuiet(3, 3));
	AssertFalse("over the limit", AfkOffer_IsQuiet(4, 3));
	AssertFalse("offers off for the server", AfkOffer_IsQuiet(0, -1));
}

void Test_IsBusier()
{
	AssertFalse("three players are no crowd", AfkOffer_IsBusier(3, 0));
	AssertTrue("four against an empty server", AfkOffer_IsBusier(4, 0));
	AssertFalse("five against three", AfkOffer_IsBusier(5, 3));
	AssertTrue("six against three", AfkOffer_IsBusier(6, 3));
}

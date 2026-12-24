// Tests of when an AFK player is offered a busier server (titan-hop/afk_pure.sp, #181)
// and of the rules of Auto seed (titan-hop/auto_seed_pure.sp, #1691).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-hop/afk_pure.sp"
#include "../titan-hop/auto_seed_pure.sp"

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
	Tests_Run("AutoSeed_AskIn", Test_AskIn);
	Tests_Run("AutoSeed_IsRunning", Test_IsRunning);
	Tests_Run("AutoSeed_ParseWord", Test_ParseWord);
	Tests_Run("AutoSeed_NextRegion", Test_NextRegion);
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

void Test_AskIn()
{
	AssertTrue("not more than once a minute", AutoSeed_AskIn(0) == 60);
	AssertTrue("the website's time", AutoSeed_AskIn(120) == 120);
	AssertTrue("often enough to keep the boost", AutoSeed_AskIn(3600) == 300);
}

void Test_IsRunning()
{
	AssertTrue("a wave", AutoSeed_IsRunning(true, true, false, false, false));
	AssertFalse("between waves", AutoSeed_IsRunning(true, false, false, false, false));
	AssertTrue("a round", AutoSeed_IsRunning(false, true, false, false, false));
	AssertTrue("sudden death", AutoSeed_IsRunning(false, false, true, false, false));
	AssertFalse("setup time", AutoSeed_IsRunning(false, true, false, false, true));
	AssertFalse("waiting for players", AutoSeed_IsRunning(false, true, false, true, false));
	AssertFalse("the round is over", AutoSeed_IsRunning(false, false, false, false, false));
}

void Test_ParseWord()
{
	bool on;
	AssertTrue("on is a word", AutoSeed_ParseWord("On", on));
	AssertTrue("and switches it on", on);
	AssertTrue("off is a word", AutoSeed_ParseWord("off", on));
	AssertFalse("and switches it off", on);
	AssertTrue("0 too", AutoSeed_ParseWord("0", on));
	AssertFalse("off again", on);
	AssertFalse("another word", AutoSeed_ParseWord("maybe", on));
}

void Test_NextRegion()
{
	char code[8];
	int pos = 0;
	AssertTrue("first", AutoSeed_NextRegion(";HK;SEA;", pos, code, sizeof(code)));
	AssertStrEq("its code", code, "HK");
	AssertTrue("second", AutoSeed_NextRegion(";HK;SEA;", pos, code, sizeof(code)));
	AssertStrEq("its code", code, "SEA");
	AssertFalse("no third", AutoSeed_NextRegion(";HK;SEA;", pos, code, sizeof(code)));
	pos = 0;
	AssertFalse("place not known", AutoSeed_NextRegion(";", pos, code, sizeof(code)));
}

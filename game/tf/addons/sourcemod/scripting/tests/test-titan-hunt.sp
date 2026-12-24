// Tests of the pure parts of titan-hunt (titan-hunt/hunt_pure.sp, #387): where
// a card may lie, what the clue says, who touches it and which news are new.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-hunt/hunt_pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-hunt",
	author = "Titan",
	description = "SourceMod tests of The Hunt: modes, clues, touching a card, news",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-hunt");
	Tests_Run("Hunt_Model", Test_Model);
	Tests_Run("Hunt_ModeOk", Test_ModeOk);
	Tests_Run("Hunt_Side", Test_Side);
	Tests_Run("Hunt_Near", Test_Near);
	Tests_Run("Hunt_Touches", Test_Touches);
	Tests_Run("Hunt_NewsSee", Test_NewsSee);
	Tests_End();
}

void Test_Model()
{
	char model[PLATFORM_MAX_PATH];
	AssertTrue("the first card has a model", Hunt_Model(1, model, sizeof(model)));
	AssertTrue("the first card is the Scout", StrEqual(model, "models/props_training/target_scout.mdl"));
	AssertTrue("the last card has a model", Hunt_Model(HUNT_CARDS, model, sizeof(model)));
	AssertTrue("the last card is the Spy", StrEqual(model, "models/props_training/target_spy.mdl"));
	AssertFalse("there is no card 0", Hunt_Model(0, model, sizeof(model)));
	AssertTrue("a wrong card leaves no model behind", model[0] == '\0');
	AssertFalse("there is no card 10", Hunt_Model(HUNT_CARDS + 1, model, sizeof(model)));
	for (int card = 1; card <= HUNT_CARDS; card++)
	{
		Hunt_Model(card, model, sizeof(model));
		AssertTrue("the game has the model", FileExists(model, true));
	}
}

void Test_ModeOk()
{
	AssertTrue("plain TF2", Hunt_ModeOk(false, false, ""));
	AssertTrue("x1000", Hunt_ModeOk(false, false, "x1000"));
	AssertFalse("never in Mann vs. Machine", Hunt_ModeOk(true, false, ""));
	AssertFalse("nor on an x1000 server that plays it", Hunt_ModeOk(true, false, "x1000"));
	AssertFalse("never on a server that pays nothing", Hunt_ModeOk(false, true, ""));
	AssertFalse("dodgeball has its own rules", Hunt_ModeOk(false, false, "dodgeball"));
	AssertFalse("so has a mode nobody thought of", Hunt_ModeOk(false, false, "something-new"));
}

static void Side_Is(const char[] label, float red, float blu, const char[] want)
{
	char side[HUNT_WORD_LEN];
	Hunt_Side(red, blu, side, sizeof(side));
	AssertTrue(label, StrEqual(side, want));
}

void Test_Side()
{
	Side_Is("near RED's spawn", 500.0, 3000.0, "red");
	Side_Is("near BLU's spawn", 3000.0, 500.0, "blu");
	Side_Is("as far from both", 2000.0, 2000.0, "middle");
	Side_Is("a little nearer to RED is still the middle", 1500.0, 2000.0, "middle");
	Side_Is("a map without BLU spawns", 500.0, HUNT_NOWHERE, "none");
	Side_Is("a map without spawns", HUNT_NOWHERE, HUNT_NOWHERE, "none");
}

static void Near_Is(const char[] label, float point, float flag, float cart, float pickup, float spawn, const char[] want)
{
	char what[HUNT_WORD_LEN];
	Hunt_Near(point, flag, cart, pickup, spawn, what, sizeof(what));
	AssertTrue(label, StrEqual(what, want));
}

void Test_Near()
{
	float no = HUNT_NOWHERE;
	Near_Is("nothing on the map", no, no, no, no, no, "none");
	Near_Is("everything far away", 9000.0, 9000.0, 9000.0, 9000.0, 9000.0, "none");
	Near_Is("a control point", 600.0, no, no, no, no, "point");
	Near_Is("the intel", no, 600.0, no, no, no, "flag");
	Near_Is("the cart", no, no, 600.0, no, no, "cart");
	Near_Is("a pack", 9000.0, no, no, 100.0, no, "pickup");
	Near_Is("a spawn", 9000.0, no, no, 900.0, 800.0, "spawn");
	Near_Is("the nearest objective wins", 700.0, 500.0, 600.0, no, no, "flag");
	Near_Is("an objective says more than a pack at its feet", 900.0, no, no, 10.0, 10.0, "point");
	Near_Is("a pack says more than a spawn", no, no, no, 300.0, 200.0, "pickup");
}

static bool Touch_At(float x, float y, float z)
{
	float spot[3] = { 100.0, 200.0, 300.0 };
	float feet[3];
	feet[0] = spot[0] + x;
	feet[1] = spot[1] + y;
	feet[2] = spot[2] + z;
	return Hunt_Touches(feet, spot);
}

void Test_Touches()
{
	AssertTrue("on the spot", Touch_At(0.0, 0.0, 0.0));
	AssertTrue("the shoulder in the card", Touch_At(40.0, 0.0, 0.0));
	AssertFalse("next to it", Touch_At(60.0, 0.0, 0.0));
	AssertFalse("next to it, both ways", Touch_At(40.0, 40.0, 0.0));
	AssertTrue("jumping through it", Touch_At(0.0, 0.0, 60.0));
	AssertTrue("on the stairs below it", Touch_At(20.0, 0.0, -30.0));
	AssertFalse("on the floor above", Touch_At(0.0, 0.0, 128.0));
	AssertFalse("on the floor below", Touch_At(0.0, 0.0, -96.0));
}

void Test_NewsSee()
{
	AssertTrue("new", Hunt_NewsSee("card-1-out"));
	AssertFalse("told already", Hunt_NewsSee("card-1-out"));
	AssertTrue("another one", Hunt_NewsSee("card-1-found"));
	AssertFalse("the first one is still told", Hunt_NewsSee("card-1-out"));
	AssertFalse("a line without an id is never told", Hunt_NewsSee(""));
	char id[HUNT_NEWS_ID_LEN];
	for (int i = 0; i < HUNT_NEWS_KEPT; i++)
	{
		FormatEx(id, sizeof(id), "later-%d", i);
		Hunt_NewsSee(id);
	}
	AssertFalse("the newest are kept", Hunt_NewsSee(id));
	AssertTrue("the oldest made room, the website has dropped it too", Hunt_NewsSee("card-1-out"));
}

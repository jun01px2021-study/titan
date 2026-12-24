// Tests of the pure parts of titan-supply: how often supplies come
// (titan-supply/rate_pure.sp, #381) and the searchable containers
// (titan-supply/containers_pure.sp, #339, #179).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/common/number>

#include "harness.sp"
#include "../titan-supply/rate_pure.sp"
#include "../titan-supply/containers_pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-supply",
	author = "Titan",
	description = "SourceMod tests of the supply rates and the searchable containers",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-supply");
	Tests_Run("Rate_Percent", Test_Percent);
	Tests_Run("Rate_ItemBoxOdds", Test_ItemBoxOdds);
	Tests_Run("Rate_Advance", Test_Advance);
	Tests_Run("Container_Comes", Test_ContainerComes);
	Tests_Run("Container_FindText", Test_FindText);
	Tests_End();
}

void Test_Percent()
{
	AssertEq("an effect that does not run is the normal rate", Rate_Percent(0), 100);
	AssertEq("a wrong number is the normal rate", Rate_Percent(-50), 100);
	AssertEq("twice as often", Rate_Percent(200), 200);
	AssertEq("less often", Rate_Percent(50), 50);
	AssertEq("never more than the most", Rate_Percent(100000), RATE_MOST);
	AssertEq("no weekend, no event", Rate_Both(0, 0), 100);
	AssertEq("weekend", Rate_Both(150, 0), 150);
	AssertEq("event on a weekday", Rate_Both(0, 200), 200);
	AssertEq("event at the weekend", Rate_Both(150, 200), 300);
}

void Test_ItemBoxOdds()
{
	AssertEq("weekday", Rate_ItemBoxOdds(100), 30);
	AssertEq("weekend", Rate_ItemBoxOdds(150), 20);
	AssertEq("weekend with an event", Rate_ItemBoxOdds(300), 10);
	AssertEq("no percent is the weekday", Rate_ItemBoxOdds(0), 30);
	AssertEq("every spot keeps a number of its own", Rate_ItemBoxOdds(5000), ITEMBOX_SPOTS);
}

/** Ticks of 10 seconds until a wait is over. The event runs from tick `from` up to and without tick `to`. */
static int Ticks(float wait, int percent, int from, int to)
{
	float waited;
	int tick;
	while (waited < wait && tick < 1000)
	{
		waited = Rate_Advance(waited, 10.0, tick >= from && tick < to ? percent : 100);
		tick++;
	}
	return tick;
}

void Test_Advance()
{
	AssertEq("no event: the whole wait", Ticks(1800.0, 200, 0, 0), 180);
	AssertEq("200 percent for the whole map: half the wait", Ticks(1800.0, 200, 0, 1000), 90);
	AssertEq("an event that starts halfway", Ticks(1800.0, 200, 90, 1000), 135);
	AssertEq("an event that ends after a quarter of the map", Ticks(1800.0, 200, 0, 45), 135);
	AssertEq("half as often", Ticks(1800.0, 50, 0, 1000), 360);
}

void Test_ContainerComes()
{
	AssertTrue("the last number of the chance wins", Container_Comes(50, 50, 0, 2));
	AssertFalse("one more does not", Container_Comes(51, 50, 0, 2));
	AssertFalse("chance 0 never comes", Container_Comes(1, 0, 0, 2));
	AssertTrue("chance 100 always comes", Container_Comes(100, 100, 1, 2));
	AssertFalse("not over the most alive", Container_Comes(1, 100, 2, 2));
	AssertFalse("most 0 is off", Container_Comes(1, 100, 0, 0));
}

void Test_FindText()
{
	char text[96];
	Container_FindText(3, 0, 0, text, sizeof(text));
	AssertStrEq("gems", text, "3 gems");
	Container_FindText(1, 0, 0, text, sizeof(text));
	AssertStrEq("one gem", text, "1 gem");
	Container_FindText(0, 1, 0, text, sizeof(text));
	AssertStrEq("a lucky coin", text, "1 lucky coin");
	Container_FindText(0, 0, 1250, text, sizeof(text));
	AssertStrEq("XP", text, "1,250 XP");
	Container_FindText(2, 2, 100, text, sizeof(text));
	AssertStrEq("all of them", text, "2 gems, 2 lucky coins, 100 XP");
	Container_FindText(0, 0, 0, text, sizeof(text));
	AssertStrEq("nothing", text, "");
}

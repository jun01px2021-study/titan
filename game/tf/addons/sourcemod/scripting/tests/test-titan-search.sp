// Tests of the shared menu search (include/titan/search.inc, #1914, #1915):
// what a player types after a command against the names of a list.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/search>

#include "harness.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan search",
	author = "Titan",
	description = "SourceMod tests of include/titan/search.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-search");
	Tests_Run("TitanSearch_Plain", Test_Plain);
	Tests_Run("TitanSearch_Fit", Test_Fit);
	Tests_Run("TitanSearch_Same", Test_Same);
	Tests_Run("TitanSearch_Singular", Test_Singular);
	Tests_Run("TitanSearch_Distance", Test_Distance);
	Tests_Run("TitanSearch_Closeness", Test_Closeness);
	Tests_End();
}

void Test_Plain()
{
	char plain[TITAN_SEARCH_LEN];
	TitanSearch_Plain("Name Tag (after name)", plain, sizeof(plain));
	AssertStrEq("small letters, no signs", plain, "nametagaftername");
	TitanSearch_Plain(" *DEAD* Tag 2 ", plain, sizeof(plain));
	AssertStrEq("digits stay", plain, "deadtag2");
	TitanSearch_Plain(" -!? ", plain, sizeof(plain));
	AssertStrEq("only signs is no search", plain, "");
}

void Test_Fit()
{
	AssertEq("one word of a name", TitanSearch_Fit("Title: Boss of Dustbowl", "dustbowl"), TitanFit_Word);
	AssertEq("spaces and case", TitanSearch_Fit("Rocket Launcher", "ROCKETLAUN"), TitanFit_Word);
	AssertEq("any order", TitanSearch_Fit("Strange Rocket Launcher", "launcher strange"), TitanFit_Word);
	AssertEq("signs", TitanSearch_Fit("Jag's Scattergun", "jags"), TitanFit_Word);
	AssertEq("inside a word", TitanSearch_Fit("Scattergun", "gun"), TitanFit_Inside);
	AssertEq("one word missing", TitanSearch_Fit("Rocket Launcher", "rocket jump"), TitanFit_None);
	AssertEq("not over two names", TitanSearch_Fit("Trail|Hat", "trailhat"), TitanFit_None);
	AssertEq("nothing typed", TitanSearch_Fit("Trail", " "), TitanFit_None);
}

void Test_Same()
{
	AssertTrue("the whole name", TitanSearch_Same("No", "no"));
	AssertTrue("signs and case", TitanSearch_Same("*cheers*", "Cheers"));
	AssertTrue("spaces", TitanSearch_Same("what's the matter", "whats the matter"));
	AssertFalse("a part of a name", TitanSearch_Same("Nope", "no"));
	AssertFalse("more than the name", TitanSearch_Same("No", "nope"));
	AssertFalse("nothing typed", TitanSearch_Same("No", " "));
	AssertFalse("nothing on both sides", TitanSearch_Same("!", "?"));
}

void Test_Singular()
{
	char typed[16] = "Hats";
	AssertTrue("has an s", TitanSearch_Singular(typed));
	AssertStrEq("without it", typed, "Hat");
	AssertFalse("too short", TitanSearch_Singular(typed));
}

void Test_Distance()
{
	AssertEq("same", TitanSearch_Distance("emote", "emote"), 0);
	AssertEq("one letter more", TitanSearch_Distance("emotee", "emote"), 1);
	AssertEq("two swapped", TitanSearch_Distance("emtoe", "emote"), 2);
	AssertEq("nothing", TitanSearch_Distance("", "abc"), 3);
}

void Test_Closeness()
{
	AssertEq("mistyped", TitanSearch_Closeness("Trail|particles", "trial"), 2);
	AssertEq("word of a name", TitanSearch_Closeness("Chat Bubble", "buble"), 1);
	AssertEq("second name", TitanSearch_Closeness("Trail|particles", "particels"), 2);
	AssertTrue("the meant one is nearest", TitanSearch_Closeness("Scattergun", "scatergun") < TitanSearch_Closeness("Shotgun", "scatergun"));
}

// Tests of the search over the cosmetics lists (titan-cosmetics/search_pure.sp,
// titantf/titan#1915): "!speak thanks", "!re flame", "!listen waltz".
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/search>

#include "harness.sp"
#include "../titan-cosmetics/search_pure.sp"
#include "../titan-cosmetics/taunt_slots_pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: cosmetics search",
	author = "Titan",
	description = "SourceMod tests of titan-cosmetics/search_pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

char g_sRows[][] =
{
	"battlecry01",
	"thanks01",
	"cm_thanks_02",
	"nothanks03",
	"Rocket Jump Waltz",
	"RocketLauncher",
	"Off|None"
};

public void OnPluginStart()
{
	Tests_Begin("titan-cosmetics-search");
	Tests_Run("CosSearch_Fit", Test_Fit);
	Tests_Run("CosSearch_Hits", Test_Hits);
	Tests_Run("CosSearch_In", Test_In);
	Tests_Run("COS_SEARCH_MAX", Test_Max);
	Tests_Run("TauntSlots_Number", Test_TauntSlots);
	Tests_End();
}

/** !taunt 1 to 8 are the slots (#2014), a higher number is a TF2 item, the rest is a name. */
void Test_TauntSlots()
{
	AssertEq("first", TauntSlots_Number("1"), 1);
	AssertEq("last", TauntSlots_Number("8"), 8);
	AssertEq("nine is no slot", TauntSlots_Number("9"), 0);
	AssertEq("zero is no slot", TauntSlots_Number("0"), 0);
	AssertEq("an item number", TauntSlots_Number("463"), 0);
	AssertEq("a name", TauntSlots_Number("floss"), 0);
	AssertEq("a name from a number", TauntSlots_Number("3rd"), 0);
	AssertEq("nothing", TauntSlots_Number(""), 0);

	char name[64];
	TauntSlots_Name(name, sizeof(name), "Peace Out [Scout]");
	AssertTrue("without its class", StrEqual(name, "Peace Out"));
	TauntSlots_Name(name, sizeof(name), "Conga");
	AssertTrue("for every class", StrEqual(name, "Conga"));
}

/** The words are split once; the answer has to be that of the shared search. */
void Test_Fit()
{
	static const char typed[][] =
	{
		"thanks", "THANKS 01", "01 thanks", "rocket", "rocket launcher", "waltz rocket", "jump rope",
		"none", "off none", "anks", "cry", " ", "-!?", "a"
	};
	char what[96];
	for (int i = 0; i < sizeof(typed); i++)
	{
		CosSearch_Begin(typed[i]);
		for (int row = 0; row < sizeof(g_sRows); row++)
		{
			FormatEx(what, sizeof(what), "\"%s\" in \"%s\"", typed[i], g_sRows[row]);
			AssertEq(what, CosSearch_Fit(g_sRows[row]), TitanSearch_Fit(g_sRows[row], typed[i]));
		}
	}
}

void Test_Hits()
{
	int hits[COS_SEARCH_MAX];
	CosSearch_Begin("thanks");
	CosSearch_AddList(g_sRows, sizeof(g_sRows), 100);
	AssertEq("three rows", CosSearch_Hits(hits), 3);
	AssertEq("from the start of a word first", hits[0], 101);
	AssertEq("a line is no letter", hits[1], 102);
	AssertEq("inside a word last", hits[2], 103);
	AssertFalse("that is all", CosSearch_More());
	CosSearch_Begin("sandvich");
	CosSearch_AddList(g_sRows, sizeof(g_sRows), 0);
	AssertEq("the last search is forgotten", CosSearch_Hits(hits), 0);
}

void Test_In()
{
	CosSearch_Begin("heavy thanks");
	AssertFalse("more than the group", CosSearch_In("Heavy"));
	AssertEq("the group's word is not asked of its rows", CosSearch_Fit("thanks01"), TitanFit_Word);
	AssertFalse("another group", CosSearch_In("Medic"));
	AssertEq("there it is", CosSearch_Fit("thanks01"), TitanFit_None);
	CosSearch_Begin("miss pauling");
	AssertTrue("only the group", CosSearch_In("Miss Pauling"));
	AssertEq("its rows are no hits for that", CosSearch_Fit("thanks01"), TitanFit_None);
	CosSearch_Begin("he");
	AssertFalse("too short for a group", CosSearch_In("Heavy"));
	CosSearch_Begin("");
	AssertFalse("nothing typed", CosSearch_In("Heavy"));
}

void Test_Max()
{
	int hits[COS_SEARCH_MAX];
	CosSearch_Begin("thanks");
	for (int i = 0; i < COS_SEARCH_MAX + 5; i++)
	{
		CosSearch_Add(i, TitanFit_Inside);
	}
	AssertTrue("more inside words", CosSearch_More());
	AssertFalse("a better one may still come", CosSearch_Full());
	CosSearch_Add(900, TitanFit_Word);
	AssertEq("not more than the most", CosSearch_Hits(hits), COS_SEARCH_MAX);
	AssertEq("the better one is first", hits[0], 900);
	for (int i = 0; i < COS_SEARCH_MAX; i++)
	{
		CosSearch_Add(1000 + i, TitanFit_Word);
	}
	AssertTrue("nothing better can come", CosSearch_Full());
	AssertEq("still the most", CosSearch_Hits(hits), COS_SEARCH_MAX);
	AssertEq("the last that fits", hits[COS_SEARCH_MAX - 1], 1000 + COS_SEARCH_MAX - 2);
}

// Tests of the contract progress hint (include/titan/common/contract-hint.inc, #1558).
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/common/utf8>
#include <titan/common/contract-hint>

#include "harness.sp"

public Plugin myinfo =
{
	name = "Titan tests: contract hint",
	author = "Titan",
	description = "SourceMod tests of the contract progress hint",
	version = "1.0.0",
	url = "https://titan.tf"
};

char g_sLong[] = "Destroy enemy buildings with a charged shot while a teammate heals you and the enemy team holds the last point of the map on hard mode";

public void OnPluginStart()
{
	Tests_Begin("titan-contract-hint");
	Tests_Run("the words of each kind", Test_Words);
	Tests_Run("a long line keeps its numbers", Test_Long);
	Tests_Run("a cut never splits a character", Test_Utf8);
	Tests_Run("several contracts at once", Test_Several);
	Tests_Run("more contracts than fit", Test_Many);
	Tests_End();
}

/** The line as the player reads it. */
void Line(char[] out, int maxlen, const char[] label, const char[] name, const char[] campaign, const char[] added, const char[] have, const char[] goal)
{
	Titan_ContractLine(out, maxlen, label, name, campaign, added, have, goal);
	Titan_HintFit(out, maxlen);
}

void Test_Words()
{
	char out[256];
	Line(out, sizeof(out), "Daily Contract", "Get 10 kills", "", "1", "3", "10");
	AssertStrEq("daily", out, "Daily Contract: Get 10 kills +1 [3/10]");
	Line(out, sizeof(out), "Campaign Contract", "Boss Hunter", "Machine Attacks", "1", "3", "10");
	AssertStrEq("campaign", out, "Campaign Contract: Boss Hunter from Machine Attacks campaign +1 [3/10]");
	Line(out, sizeof(out), "Campaign Contract", "Boss Hunter", "Winter Campaign", "1", "3", "10");
	AssertStrEq("campaign is not said twice", out, "Campaign Contract: Boss Hunter from Winter Campaign +1 [3/10]");
	Titan_ContractText(out, sizeof(out), "Side Contract complete", "Get 10 kills", "", "");
	Titan_HintFit(out, sizeof(out));
	AssertStrEq("complete", out, "Side Contract complete: Get 10 kills");
}

/** The line fits, has its label first and its numbers last. */
void CheckLine(const char[] what, const char[] out, const char[] label, const char[] tail)
{
	char text[96];
	FormatEx(text, sizeof(text), "%s: at most one line", what);
	AssertTrue(text, strlen(out) <= TITAN_HINT_LINE);
	FormatEx(text, sizeof(text), "%s: label first", what);
	AssertEq(text, StrContains(out, label), 0);
	int at = strlen(out) - strlen(tail);
	FormatEx(text, sizeof(text), "%s: numbers last", what);
	AssertTrue(text, at > 0 && StrEqual(out[at], tail));
}

void Test_Long()
{
	char out[256];
	Line(out, sizeof(out), "Market Contract", g_sLong, "", "1,000", "250,000", "1,000,000");
	CheckLine("long name", out, "Market Contract: Destroy", " +1,000 [250,000/1,000,000]");
	AssertTrue("the name ends in dots", StrContains(out, "... +1,000") > 0);

	Line(out, sizeof(out), "Campaign Contract", g_sLong, "Machine Attacks", "1", "3", "10");
	CheckLine("long name, short campaign", out, "Campaign Contract: Destroy", "... from Machine Attacks campaign +1 [3/10]");

	Line(out, sizeof(out), "Campaign Contract", g_sLong, g_sLong, "1,000", "250,000", "1,000,000");
	CheckLine("both long", out, "Campaign Contract: Destroy", "... campaign +1,000 [250,000/1,000,000]");
	AssertTrue("both are there", StrContains(out, "... from Destroy") > 0);

	Line(out, sizeof(out), "Campaign Contract", "Boss Hunter", g_sLong, "1", "3", "10");
	CheckLine("long campaign", out, "Campaign Contract: Boss Hunter from Destroy", "... campaign +1 [3/10]");
}

void Test_Utf8()
{
	for (int bytes = 0; bytes < 40; bytes++)
	{
		char text[64] = "★ é 😀 ★★★ ééé 😀😀 ★ é";
		Titan_HintCut(text, bytes);
		int size = strlen(text);
		AssertTrue("fits", size <= bytes);
		AssertEq("whole characters only", Titan_Utf8Clean(text), size);
	}
}

/** Every contract keeps its label and its numbers; only the names get shorter. */
void Test_Several()
{
	char line[256];
	char hint[TITAN_HINT_ROOM];
	Titan_ContractLine(line, sizeof(line), "Campaign Contract", g_sLong, "Machine Attacks", "1", "3", "10");
	AssertTrue("first", Titan_HintAdd(hint, sizeof(hint), line));
	Titan_ContractLine(line, sizeof(line), "Daily Contract", g_sLong, "", "2", "4", "20");
	AssertTrue("second", Titan_HintAdd(hint, sizeof(hint), line));
	Titan_ContractLine(line, sizeof(line), "Daily Contract", g_sLong, "", "3", "5", "30");
	AssertTrue("third", Titan_HintAdd(hint, sizeof(hint), line));
	Titan_HintFit(hint, sizeof(hint));
	AssertTrue("fits in one hint", strlen(hint) <= TITAN_LIMIT_HINT);
	AssertTrue("the campaign stays", StrContains(hint, "... from Machine Attacks campaign +1 [3/10]\nDaily Contract: ") > 0);
	AssertTrue("numbers of the second", StrContains(hint, "... +2 [4/20]\nDaily Contract: ") > 0);
	AssertTrue("numbers of the third", StrContains(hint, "... +3 [5/30]") == strlen(hint) - 13);
}

void Test_Many()
{
	char line[256];
	char hint[TITAN_HINT_ROOM];
	int added = 0;
	Titan_ContractLine(line, sizeof(line), "Campaign Contract", "Boss Hunter", "", "1,000", "250,000", "1,000,000");
	while (added < 12 && Titan_HintAdd(hint, sizeof(hint), line))
	{
		added++;
	}
	AssertEq("all were collected", added, 12);
	Titan_HintFit(hint, sizeof(hint));
	int size = strlen(hint);
	AssertTrue("fits in one hint", size > 0 && size <= TITAN_LIMIT_HINT);
	AssertTrue("the last line is whole", size > 20 && StrEqual(hint[size - 20], " [250,000/1,000,000]"));
}

// Tests of the contract progress hint (include/titan/common/contract-hint.inc, #1558).
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/common/utf8>
#include <titan/common/contract-hint>

#include "harness.sp"

/** What the TF2 client draws of a hint: wchar_t szBuf[128] in game/client/hud_hintdisplay.cpp. */
#define DRAWN 127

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
	Tests_Run("two contracts of one kind", Test_Two);
	Tests_Run("names that differ at the end", Test_Differ);
	Tests_Run("three contracts", Test_Three);
	Tests_Run("four contracts", Test_Four);
	Tests_Run("two kinds", Test_Kinds);
	Tests_Run("lines that wait come first", Test_Waiting);
	Tests_Run("one name, two goals", Test_Goals);
	Tests_Run("plain lines", Test_Plain);
	Tests_Run("many contracts, every page whole", Test_Many);
	Tests_End();
}

ArrayList NewLines()
{
	return new ArrayList(sizeof(TitanHintLine));
}

/** Adds one contract as the plugins do. */
void Add(ArrayList lines, const char[] label, const char[] name, const char[] added, const char[] have, const char[] goal)
{
	char line[256];
	Titan_ContractLine(line, sizeof(line), label, name, added, have, goal);
	Titan_HintRead(line, lines);
}

/** The next hint as the player reads it, after the checks every hint has to pass. */
int Page(ArrayList lines, char[] out, int maxlen)
{
	int shown = Titan_HintPage(lines, out, maxlen);
	AssertTrue("drawn whole", strlen(out) <= DRAWN);
	AssertEq("no mark is left", FindCharInString(out, TITAN_FIT_MARK_NAME), -1);
	return shown;
}

/** Every line of `text` that has numbers ends with them. */
void CheckLines(const char[] text, int want)
{
	char rows[TITAN_HINT_LINES][160];
	int count = ExplodeString(text, "\n", rows, sizeof(rows), sizeof(rows[]));
	AssertEq("lines", count, want);
	for (int i = 0; i < count; i++)
	{
		int len = strlen(rows[i]);
		AssertTrue("ends with its numbers", len > 5 && rows[i][len - 1] == ']' && StrContains(rows[i], " [") > 0);
	}
}

void Test_Words()
{
	AssertEq("the limit", TITAN_LIMIT_HINT, DRAWN);
	char out[256];
	ArrayList lines = NewLines();
	Add(lines, "Daily Contract", "Get 10 kills", "1", "3", "10");
	AssertEq("one line", Page(lines, out, sizeof(out)), 1);
	AssertStrEq("daily", out, "Daily Contract: Get 10 kills +1 [3/10]");
	AssertEq("nothing waits", lines.Length, 0);
	AssertEq("an empty list", Page(lines, out, sizeof(out)), 0);

	char line[256];
	Titan_ContractText(line, sizeof(line), "Side Contract complete", "Get  10\nkills ", "");
	Titan_HintRead(line, lines);
	Page(lines, out, sizeof(out));
	AssertStrEq("complete", out, "Side Contract complete: Get 10 kills");
	delete lines;
}

void Test_Long()
{
	char out[256], line[160];
	ArrayList lines = NewLines();
	Add(lines, "Market Contract", g_sLong, "1,000", "250,000", "1,000,000");
	Page(lines, out, sizeof(out));
	AssertEq("label first", StrContains(out, "Market Contract: Destroy"), 0);
	AssertTrue("dots, then the numbers", StrContains(out, "... +1,000 [250,000/1,000,000]") == strlen(out) - 30);
	AssertTrue("the room is used", strlen(out) > DRAWN - 8);

	// A small buffer (the community goal) cuts the name, never the numbers.
	Titan_ContractLine(line, sizeof(line), "Community goal", g_sLong, "1,000", "250,000", "1,000,000");
	AssertTrue("numbers stay", StrContains(line, "[250,000/1,000,000]") == strlen(line) - 19);
	delete lines;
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
	for (int cap = 8; cap < 60; cap++)
	{
		char text[TITAN_HINT_NAME] = "玩家玩家玩家玩家玩家玩家玩家玩家玩家玩家一二三四";
		Titan_HintShorten(text, sizeof(text), cap, 61);
		int size = strlen(text);
		AssertTrue("fits", size <= cap);
		AssertEq("whole characters only", Titan_Utf8Clean(text), size);
	}
}

/** The report of 24 December: the second line ended inside its numbers. */
void Test_Two()
{
	char out[256];
	ArrayList lines = NewLines();
	Add(lines, "Campaign Contract", "Eliminate Robots (Machine Manifest I)", "1", "6,599", "30,000");
	Add(lines, "Campaign Contract", "Eliminate Robots (Machine Manifest II)", "1", "6,599", "30,000");
	AssertEq("both show", Page(lines, out, sizeof(out)), 2);
	CheckLines(out, 2);
	AssertStrEq("the kind once, the difference stays", out,
		"Campaign Contract: Eliminate Robots (Machine Mani...I) +1 [6,599/30,000]\nEliminate Robots (Machine Man...II) +1 [6,599/30,000]");
	delete lines;
}

void Test_Differ()
{
	char text[TITAN_HINT_NAME] = "Eliminate Robots (Machine Manifest II)";
	Titan_HintShorten(text, sizeof(text), 20, 36);
	AssertStrEq("the shared middle goes", text, "Eliminate Robo...II)");
	strcopy(text, sizeof(text), "Win on Badwater");
	Titan_HintShorten(text, sizeof(text), 20, 7);
	AssertStrEq("a short name stays", text, "Win on Badwater");
	strcopy(text, sizeof(text), "Win on Badwater as a Medic without dying");
	Titan_HintShorten(text, sizeof(text), 20, 7);
	AssertStrEq("a difference in the part that stays", text, "Win on Badwater a...");
	strcopy(text, sizeof(text), "Win a round as a Medic who never drops the charge");
	Titan_HintShorten(text, sizeof(text), 20, 17);
	AssertStrEq("a long rest is cut at its end too", text, "Win a...Medic wh...");
}

void Test_Three()
{
	char out[256];
	ArrayList lines = NewLines();
	Add(lines, "Campaign Contract", "Eliminate Robots (Machine Manifest I)", "1", "6,599", "30,000");
	Add(lines, "Campaign Contract", "Eliminate Robots (Machine Manifest II)", "1", "12,041", "40,000");
	Add(lines, "Campaign Contract", "Eliminate Robots with Sentries", "1", "29,999", "50,000");
	AssertEq("all show", Page(lines, out, sizeof(out)), 3);
	CheckLines(out, 3);
	AssertTrue("first", StrContains(out, "I) +1 [6,599/30,000]\n") > 0);
	AssertTrue("second", StrContains(out, "II) +1 [12,041/40,000]\n") > 0);
	AssertTrue("third", StrContains(out, "with") > 0);
	delete lines;
}

void Test_Four()
{
	char out[256];
	ArrayList lines = NewLines();
	Add(lines, "Campaign Contract", "Eliminate Robots (Machine Manifest I)", "1", "6,599", "30,000");
	Add(lines, "Campaign Contract", "Eliminate Robots (Machine Manifest II)", "1", "12,041", "40,000");
	Add(lines, "Campaign Contract", "Eliminate Robots (Machine Manifest III)", "1", "29,999", "50,000");
	Add(lines, "Campaign Contract", "Defend the hatch", "1", "31,500", "60,000");
	int shown = Page(lines, out, sizeof(out));
	CheckLines(out, shown);
	AssertTrue("some wait", shown >= 2 && lines.Length == 4 - shown);
	AssertTrue("the last one waits", StrContains(out, "60,000") == -1);
	int rest = lines.Length;
	AssertEq("the rest shows next", Page(lines, out, sizeof(out)), rest);
	CheckLines(out, rest);
	AssertEq("with its kind", StrContains(out, "Campaign Contract: "), 0);
	AssertTrue("the last one", StrContains(out, "Defend the hatch +1 [31,500/60,000]") > 0);
	delete lines;
}

/** The kind shows again when it changes; lines of one kind stand together. */
void Test_Kinds()
{
	char out[256];
	ArrayList lines = NewLines();
	Add(lines, "Campaign Contract", "Boss Hunter", "1", "3", "10");
	Add(lines, "Community goal", "Kill robots", "1", "4", "20");
	Add(lines, "Campaign Contract", "Tank Buster", "1", "5", "30");
	AssertEq("all show", Page(lines, out, sizeof(out)), 3);
	AssertStrEq("the text", out,
		"Campaign Contract: Boss Hunter +1 [3/10]\nTank Buster +1 [5/30]\nCommunity goal: Kill robots +1 [4/20]");
	delete lines;
}

/** Progress before the rest was shown: those lines lead, with their new numbers. */
void Test_Waiting()
{
	char out[256];
	ArrayList lines = NewLines();
	TitanHintLine line;
	Add(lines, "Daily Contract", "Third", "1", "7", "30,000");
	lines.GetArray(0, line, sizeof(line));
	line.fresh = false;
	lines.SetArray(0, line, sizeof(line));
	Add(lines, "Daily Contract", "First", "1", "2", "30,000");
	Add(lines, "Daily Contract", "Third", "1", "8", "30,000");
	AssertEq("no line twice", Page(lines, out, sizeof(out)), 2);
	AssertStrEq("the text", out, "Daily Contract: Third +1 [8/30,000]\nFirst +1 [2/30,000]");
	delete lines;
}

void Test_Goals()
{
	char out[256];
	ArrayList lines = NewLines();
	Add(lines, "Campaign Contract", "Eliminate Robots", "1", "9", "100");
	Add(lines, "Campaign Contract", "Eliminate Robots", "1", "9", "30,000");
	AssertEq("both show", Page(lines, out, sizeof(out)), 2);
	AssertStrEq("the text", out, "Campaign Contract: Eliminate Robots +1 [9/100]\nEliminate Robots +1 [9/30,000]");
	delete lines;
}

/** A list without contracts (!boosts): whole lines, in their order. */
void Test_Plain()
{
	char out[256];
	ArrayList lines = NewLines();
	Titan_HintRead("XP Boosts\nDouble XP Weekend (2X)\nTitan+ (1.5X)\nWelcome back (2X XP, 2X credits), 1 day 4 hours left\nRegion owner (1.15X)\nFill all 10 slots: MvM (4X). Invite your friends!", lines);
	AssertEq("read", lines.Length, 6);
	AssertEq("first", Page(lines, out, sizeof(out)), 5);
	AssertStrEq("whole lines", out,
		"XP Boosts\nDouble XP Weekend (2X)\nTitan+ (1.5X)\nWelcome back (2X XP, 2X credits), 1 day 4 hours left\nRegion owner (1.15X)");
	AssertEq("next", Page(lines, out, sizeof(out)), 1);
	AssertStrEq("the rest", out, "Fill all 10 slots: MvM (4X). Invite your friends!");
	delete lines;
}

void Test_Many()
{
	char hint[TITAN_HINT_ROOM], line[256], name[96], out[256];
	int added = 0;
	for (int i = 0; i < 12; i++)
	{
		FormatEx(name, sizeof(name), "Eliminate Robots with Sentries, part %d", i + 1);
		Titan_ContractLine(line, sizeof(line), "Campaign Contract", name, "1,000", "250,000", "1,000,000");
		added += Titan_HintAdd(hint, sizeof(hint), line) ? 1 : 0;
	}
	AssertTrue("collected", added >= 10);
	ArrayList lines = NewLines();
	Titan_HintRead(hint, lines);
	int seen = 0;
	for (int page = 0; page < 12 && lines.Length > 0; page++)
	{
		int shown = Page(lines, out, sizeof(out));
		AssertTrue("a page has a line", shown > 0);
		CheckLines(out, shown);
		seen += shown;
	}
	AssertEq("every line was shown", seen, added);
	delete lines;
}

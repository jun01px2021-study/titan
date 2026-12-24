// Tests of the quiz and quick kinds' rules (titan-missions/
// sidequest-quick-rules.sp, #1588, #1370): the sums, a word backwards, the
// typed answer, base64 and the panel's goal line. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-rules-race.sp"
#include "../titan-missions/sidequest-quick-rules.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions quiz and quick kinds",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-quick-rules.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sq-quick");
	Tests_Run("SideQuest_MathShort", Test_MathShort);
	Tests_Run("SideQuest_MathLong", Test_MathLong);
	Tests_Run("SideQuest_Reverse", Test_Reverse);
	Tests_Run("SideQuest_SameAnswer", Test_SameAnswer);
	Tests_Run("SideQuest_DecodeBase64", Test_DecodeBase64);
	Tests_Run("SideQuest_GoalLine", Test_GoalLine);
	Tests_End();
}

void Test_MathShort()
{
	char sum[48];
	AssertEq("plus", SideQuest_MathShort(0, 5, 7, sum, sizeof(sum)), 32);
	AssertStrEq("plus text", sum, "15 + 17 = ?");
	AssertEq("minus", SideQuest_MathShort(1, 5, 7, sum, sizeof(sum)), 7);
	AssertStrEq("minus text", sum, "15 - 8 = ?");
	AssertEq("times", SideQuest_MathShort(2, 5, 7, sum, sizeof(sum)), 63);
	AssertStrEq("times text", sum, "7 x 9 = ?");
	AssertEq("divided", SideQuest_MathShort(3, 5, 7, sum, sizeof(sum)), 7);
	AssertStrEq("divided text", sum, "63 / 9 = ?");
	AssertEq("minus never goes below 0", SideQuest_MathShort(1, 0, 9, sum, sizeof(sum)), 0);
}

void Test_MathLong()
{
	char sum[64];
	AssertEq("x before +", SideQuest_MathLong(0, 5, 7, 3, sum, sizeof(sum)), 76);
	AssertStrEq("x before + text", sum, "7 x 9 + 13 = ?");
	AssertEq("+ then x", SideQuest_MathLong(1, 5, 7, 3, sum, sizeof(sum)), 60);
	AssertStrEq("+ then x text", sum, "15 + 9 x 5 = ?");
	AssertEq("x then -", SideQuest_MathLong(2, 5, 7, 62, sum, sizeof(sum)), 0);
	AssertStrEq("x then - text", sum, "7 x 9 - 63 = ?");
	AssertEq("+ and -", SideQuest_MathLong(3, 5, 7, 3, sum, sizeof(sum)), 28);
	AssertStrEq("+ and - text", sum, "15 + 17 - 4 = ?");
}

void Test_Reverse()
{
	char out[16];
	SideQuest_Reverse("Sentry", out, sizeof(out));
	AssertStrEq("backwards", out, "yrtneS");
	SideQuest_Reverse("", out, sizeof(out));
	AssertStrEq("empty", out, "");
}

void Test_SameAnswer()
{
	AssertTrue("same", SideQuest_SameAnswer("32", "32"));
	AssertTrue("capitals", SideQuest_SameAnswer("sentry", "Sentry"));
	AssertTrue("quotes and spaces", SideQuest_SameAnswer("\" Sentry \"", "Sentry"));
	AssertFalse("wrong", SideQuest_SameAnswer("33", "32"));
	AssertFalse("part of it", SideQuest_SameAnswer("Sentry Gun", "Sentry"));
	AssertFalse("no answer set", SideQuest_SameAnswer("", ""));
}

void Test_DecodeBase64()
{
	char out[32];
	AssertEq("two pads", SideQuest_DecodeBase64("VGl0YW4gVEYyIQ==", out, sizeof(out)), 10);
	AssertStrEq("text", out, "Titan TF2!");
	AssertEq("one pad", SideQuest_DecodeBase64("VEYyPz8=", out, sizeof(out)), 5);
	AssertStrEq("one pad text", out, "TF2??");
	AssertEq("empty", SideQuest_DecodeBase64("", out, sizeof(out)), 0);
	char tiny[4];
	AssertEq("cut to the buffer", SideQuest_DecodeBase64("VGl0YW4gVEYyIQ==", tiny, sizeof(tiny)), 3);
	AssertStrEq("cut text", tiny, "Tit");
}

void Test_GoalLine()
{
	char line[64];
	SideQuest_GoalLine(SQ_KIND_DESTROY, 12.0, true, "18 players", line, sizeof(line));
	AssertStrEq("a number", line, "Goal 12 (18 players)");
	SideQuest_GoalLine(SQ_KIND_CART, 0.0, true, "2 players", line, sizeof(line));
	AssertStrEq("percent, no key bind sign", line, "Goal 100％ (2 players)");
	SideQuest_GoalLine(SQ_KIND_QUIZ, 1.0, false, "1 player", line, sizeof(line));
	AssertStrEq("the quiz with one team", line, "Goal: in time (1 player)");
	SideQuest_GoalLine(SQ_KIND_TARGET, 1.0, true, "6 players", line, sizeof(line));
	AssertStrEq("target elimination", line, "Goal: be first (6 players)");
	SideQuest_GoalLine(SQ_KIND_LASTSTAND, 0.0, false, "6 players", line, sizeof(line));
	AssertStrEq("hold", line, "Goal: hold to the end (6 players)");
	SideQuest_GoalLine(SQ_KIND_SIMON, 6.0, false, "6 players", line, sizeof(line));
	AssertStrEq("Titan.TF says", line, "Goal: every call (6 players)");
}

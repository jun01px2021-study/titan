// Tests of "Did you mean !ready?" (titan-chat/didyoumean-pure.sp, #1959): which command a wrong
// word offers, in which order, and when the player sees a menu, a chat line or nothing.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-chat/didyoumean-pure.sp"

#define MATCHES 5

public Plugin myinfo =
{
	name = "Titan tests: titan-chat did you mean",
	author = "Titan",
	description = "SourceMod tests of titan-chat/didyoumean-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

/** Commands of the pretended server: name, description, times used, staff only, MvM server only. */
static const char COMMANDS[][][] = {
	{ "ready", "Vote to ready everyone up (MvM)", "9", "", "mvm" },
	{ "voteready", "Vote to ready everyone up (MvM)", "0", "", "mvm" },
	{ "radio", "Open the radio", "3", "", "" },
	{ "rtv", "Vote for another map", "50", "", "" },
	{ "rtd", "Roll the dice", "80", "", "" },
	{ "trails", "Pick a trail", "4", "", "" },
	{ "trail", "Pick a trail", "2", "", "" },
	{ "kick", "Kick a player", "7", "staff", "" },
	{ "inventory", "Open your backpack", "5", "", "" },
	{ "leaderboards", "Show the leaderboards", "1", "", "" },
	{ "taunt", "Play a taunt", "6", "", "" },
	{ "adminmenu", "Admin menu", "0", "", "" },
	{ "petname", "", "0", "", "" },
	{ "maps", "List the maps", "1", "", "" },
	{ "mars", "Fly to Mars", "1", "", "" },
};

public void OnPluginStart()
{
	Tests_Begin("titan-chat-didyoumean");
	Tests_Run("split", Test_Split);
	Tests_Run("other names", Test_OtherNames);
	Tests_Run("one inside the other", Test_Contains);
	Tests_Run("distance", Test_Distance);
	Tests_Run("typos", Test_Typos);
	Tests_Run("short words", Test_ShortWords);
	Tests_Run("ties", Test_Ties);
	Tests_Run("one description once", Test_SameDescription);
	Tests_Run("staff commands", Test_Staff);
	Tests_Run("modes", Test_Modes);
	Tests_Run("the answer", Test_Answer);
	Tests_Run("description", Test_Describe);
	Tests_End();
}

/** The names a player or staff member is offered, like "ready radio". */
static void Offers(const char[] word, char[] out, int maxlength, bool mvm = true, bool staff = false)
{
	ArrayList list = new ArrayList(sizeof(DymCommand));
	DymCommand command;
	for (int i = 0; i < sizeof(COMMANDS); i++)
	{
		strcopy(command.name, sizeof(command.name), COMMANDS[i][0]);
		strcopy(command.desc, sizeof(command.desc), COMMANDS[i][1]);
		command.used = StringToInt(COMMANDS[i][2]);
		command.score = DymPure_Score(word, command.name);
		bool access = staff || COMMANDS[i][3][0] == '\0';
		bool mode = mvm || COMMANDS[i][4][0] == '\0';
		if (command.score != DYM_NO_MATCH && DymPure_Allowed(command.name, command.desc, access, mode))
		{
			DymPure_Add(list, command, MATCHES);
		}
	}
	out[0] = '\0';
	for (int i = 0; i < list.Length; i++)
	{
		list.GetArray(i, command);
		Format(out, maxlength, "%s%s%s", out, i == 0 ? "" : " ", command.name);
	}
	delete list;
}

static void AssertOffers(const char[] word, const char[] expected, bool mvm = true, bool staff = false)
{
	char offers[256];
	Offers(word, offers, sizeof(offers), mvm, staff);
	AssertStrEq(word, offers, expected);
}

static void AssertSplit(const char[] line, bool expected, const char[] expectedWord = "", const char[] expectedRest = "")
{
	char word[DYM_WORD], rest[64];
	bool split = DymPure_Split(line, word, sizeof(word), rest, sizeof(rest));
	AssertTrue(line, split == expected);
	if (expected)
	{
		AssertStrEq("the word", word, expectedWord);
		AssertStrEq("the rest", rest, expectedRest);
	}
}

void Test_Split()
{
	AssertSplit("!AutoReady", true, "autoready");
	AssertSplit("/radoi  never gonna  ", true, "radoi", "never gonna");
	AssertSplit("!top_10", true, "top_10");
	AssertSplit("!!!", false);
	AssertSplit("!", false);
	AssertSplit("!5", false);
	AssertSplit("!a", false);
	AssertSplit("!wow!", false);
	AssertSplit("! ready", false);
	AssertSplit("autoready", false);
	AssertSplit("gg !ready", false);
	AssertSplit("!aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", false);
}

void Test_OtherNames()
{
	AssertTrue("autoready", DymPure_IsOtherName("autoready", "ready"));
	AssertFalse("not of another command", DymPure_IsOtherName("autoready", "radio"));
	AssertFalse("a part of one", DymPure_IsOtherName("auto", "ready"));
	AssertOffers("autoready", "ready");
	AssertOffers("stash", "inventory");
	AssertTrue("before a typo", DymPure_Score("rdy", "ready") < DymPure_Score("raedy", "ready"));
}

void Test_Contains()
{
	AssertOffers("readynow", "ready");
	AssertOffers("trailsmenu", "trails");
	AssertOffers("board", "leaderboards");
	AssertTrue("the closest length first", DymPure_Score("trails1", "trails") < DymPure_Score("trails1", "trail"));
	AssertTrue("before a typo", DymPure_Score("readyy", "ready") < DymPure_Score("raedy", "ready"));
	AssertTrue("a small part is no match", DymPure_Score("everythingreadyforyou", "ready") == DYM_NO_MATCH);
}

void Test_Distance()
{
	AssertEq("same", DymPure_Distance("ready", "ready"), 0);
	AssertEq("swapped", DymPure_Distance("raedy", "ready"), 1);
	AssertEq("dropped", DymPure_Distance("redy", "ready"), 1);
	AssertEq("added", DymPure_Distance("reaady", "ready"), 1);
	AssertEq("changed", DymPure_Distance("reody", "ready"), 1);
	AssertEq("two", DymPure_Distance("invantary", "inventory"), 2);
	AssertEq("empty", DymPure_Distance("", "abc"), 3);
}

void Test_Typos()
{
	AssertOffers("raedy", "ready");
	AssertOffers("tuant", "taunt");
	AssertOffers("invantary", "inventory");
	AssertOffers("leadrbords", "leaderboards");
	AssertOffers("rodeo", "");
	AssertOffers("banana", "");
}

void Test_ShortWords()
{
	AssertEq("two letters", DymPure_TypoLimit(2), 0);
	AssertEq("three letters", DymPure_TypoLimit(3), 1);
	AssertEq("six letters", DymPure_TypoLimit(6), 2);
	AssertEq("ten letters", DymPure_TypoLimit(10), 3);
	AssertOffers("rt", "");
	AssertOffers("gtv", "");
	AssertTrue("three letters inside a word", DymPure_Score("ten", "listen") == DYM_NO_MATCH);
	AssertTrue("three letters at its start", DymPure_Score("map", "maps") != DYM_NO_MATCH);
}

void Test_Ties()
{
	AssertOffers("rtb", "rtd rtv");
	AssertOffers("mabs", "maps mars");
}

void Test_SameDescription()
{
	AssertOffers("trailss", "trails");
	AssertOffers("traill", "trail");
}

void Test_Staff()
{
	AssertOffers("kik", "");
	AssertOffers("kik", "kick", true, true);
	AssertOffers("adminmenus", "");
	AssertOffers("petnames", "");
}

void Test_Modes()
{
	char tag[8];
	AssertOffers("autoready", "", false);
	AssertOffers("autoready", "ready", true);
	DymPure_DescriptionMode("Vote for this MvM map's next mission", tag, sizeof(tag));
	AssertStrEq("MvM", tag, "MVM");
	DymPure_DescriptionMode("What to do next on a Machine Attacks map", tag, sizeof(tag));
	AssertStrEq("Machine Attacks", tag, "MA");
	DymPure_DescriptionMode("Open the radio", tag, sizeof(tag));
	AssertStrEq("every mode", tag, "");
}

void Test_Answer()
{
	AssertTrue("a menu", DymPure_Answer(false, false, 60.0, 5.0, 1, false) == DymAnswer_Menu);
	AssertTrue("an open vote: a line", DymPure_Answer(false, false, 60.0, 5.0, 1, true) == DymAnswer_Line);
	AssertTrue("another plugin answers", DymPure_Answer(true, false, 60.0, 5.0, 1, false) == DymAnswer_Nothing);
	AssertTrue("never mind", DymPure_Answer(false, true, 60.0, 5.0, 1, false) == DymAnswer_Nothing);
	AssertTrue("too soon", DymPure_Answer(false, false, 2.0, 5.0, 1, false) == DymAnswer_Nothing);
	AssertTrue("no match", DymPure_Answer(false, false, 60.0, 5.0, 0, false) == DymAnswer_Nothing);
}

void Test_Describe()
{
	char out[DYM_DESC];
	DymPure_Describe("Open the help menu, or look up a command: sm_help [words]", out, sizeof(out));
	AssertStrEq("without its usage", out, "Open the help menu, or look up a command");
	DymPure_Describe("Roll the dice", out, sizeof(out));
	AssertStrEq("as it is", out, "Roll the dice");
}

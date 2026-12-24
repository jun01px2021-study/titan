// Tests of the name tag rules (titan-chat/nametags-pure.sp, #1139): colour
// codes taken out or turned into chat switches, which tags fit next to the
// name (counted in words, as the site counts them) and when the codes stay;
// a gradient or painted tag shaded a colour per run of letters (#1357); the
// name with its tags on the scoreboard (#231).
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/common/string>
#include <titan/common/shimmer>

#include "harness.sp"
#include "../titan-chat/nametags-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-chat name tags",
	author = "Titan",
	description = "SourceMod tests of titan-chat/nametags-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-chat-nametags");
	Tests_Run("NameTags_StripCodes", Test_StripCodes);
	Tests_Run("NameTags_ColorCodes", Test_ColorCodes);
	Tests_Run("NameTags_FitSizes", Test_FitSizes);
	Tests_Run("NameTags_BoardName", Test_BoardName);
	Tests_Run("NameTags_EntryUserId", Test_EntryUserId);
	Tests_Run("NameTags_KeepCodes", Test_KeepCodes);
	Tests_Run("Titan_GradientAt", Test_GradientAt);
	Tests_Run("NameTags_GradientRuns", Test_GradientRuns);
	Tests_Run("NameTags_GradientCodes", Test_GradientCodes);
	Tests_End();
}

void Test_StripCodes()
{
	char tag[160];
	strcopy(tag, sizeof(tag), "#5773f1Bl#6a74eea#7374ecck Knight");
	NameTags_StripCodes(tag);
	AssertStrEq("gradient tag keeps its words", tag, "Black Knight");
	strcopy(tag, sizeof(tag), "#zzzzzzWinter");
	NameTags_StripCodes(tag);
	AssertStrEq("not a colour code: kept", tag, "#zzzzzzWinter");
	strcopy(tag, sizeof(tag), "C#");
	NameTags_StripCodes(tag);
	AssertStrEq("a lone # is kept", tag, "C#");
}

void Test_ColorCodes()
{
	char tag[160];
	strcopy(tag, sizeof(tag), "#5773f1Bl#6a74eea");
	NameTags_ColorCodes(tag);
	AssertStrEq("codes become chat switches", tag, "\x075773f1Bl\x076a74eea");
}

void Test_FitSizes()
{
	bool front, back;
	NameTags_FitSizes(16, 12, 0, front, back);
	AssertTrue("front tag next to a 16 byte name", front);
	AssertFalse("no back tag", back);
	NameTags_FitSizes(10, 10, 10, front, back);
	AssertTrue("both fit: front", front);
	AssertTrue("both fit: back", back);
	NameTags_FitSizes(30, 20, 10, front, back);
	AssertFalse("front too long", front);
	AssertTrue("back alone fits", back);
	NameTags_FitSizes(40, 12, 0, front, back);
	AssertFalse("name too long for the tag", front);
	NameTags_FitSizes(32, 0, 0, front, back);
	AssertFalse("no tags: front", front);
	AssertFalse("no tags: back", back);
}

void Test_BoardName()
{
	char out[NAME_BOARD_ROOM + 1];
	AssertTrue("both tags fit", NameTags_BoardName("Kettle Drum", "Sir", "of Dustbowl", out, sizeof(out)));
	AssertStrEq("tag, name, tag", out, "Sir Kettle Drum of Dustbowl");
	AssertTrue("exactly 31 bytes", NameTags_BoardName("Kettle Drum", "Esquire", "of Dustbowl", out, sizeof(out)));
	AssertStrEq("nothing is cut at 31 bytes", out, "Esquire Kettle Drum of Dustbowl");
	AssertTrue("32 bytes: one tag", NameTags_BoardName("Kettle Drums", "Esquire", "of Dustbowl", out, sizeof(out)));
	AssertStrEq("the back tag is left out first", out, "Esquire Kettle Drums");
	AssertTrue("a back tag alone", NameTags_BoardName("Kettle Drum", "", "100%", out, sizeof(out)));
	AssertStrEq("a percent sign becomes a dot", out, "Kettle Drum 100.");
	AssertFalse("no tags", NameTags_BoardName("Kettle Drum", "", "", out, sizeof(out)));
	AssertStrEq("no tags: the name", out, "Kettle Drum");
	AssertFalse("no room", NameTags_BoardName("A name of thirty-one characters", "Sir", "Jr.", out, sizeof(out)));
	AssertStrEq("no room: the whole name", out, "A name of thirty-one characters");
}

void Test_EntryUserId()
{
	char entry[40];
	strcopy(entry, sizeof(entry), "Kettle Drum");
	entry[32] = 0xC4;
	entry[33] = 0x09;
	AssertEq("low byte first, high bytes unsigned", NameTags_EntryUserId(entry), 2500);
}

void Test_KeepCodes()
{
	AssertTrue("short coded tag keeps its colours", NameTags_KeepCodes(16, 40, 0));
	AssertTrue("at the limit", NameTags_KeepCodes(16, 95, 0));
	AssertFalse("past the limit: one colour", NameTags_KeepCodes(16, 96, 0));
	AssertTrue("nothing shown", NameTags_KeepCodes(16, 0, 0));
}

void Test_GradientAt()
{
	int stops[3] = { 0xFF0000, 0x00FF00, 0x0000FF };
	int rgb[3];
	Titan_GradientAt(stops, 3, 0.0, rgb);
	AssertEq("start: first stop r", rgb[0], 0xFF);
	AssertEq("start: first stop g", rgb[1], 0);
	Titan_GradientAt(stops, 3, 0.5, rgb);
	AssertEq("middle: second stop g", rgb[1], 0xFF);
	AssertEq("middle: second stop r", rgb[0], 0);
	Titan_GradientAt(stops, 3, 1.0, rgb);
	AssertEq("end: last stop b", rgb[2], 0xFF);
	Titan_GradientAt(stops, 3, 0.25, rgb);
	AssertEq("a blend between stops r", rgb[0], 128);
	AssertEq("a blend between stops g", rgb[1], 128);
	Titan_GradientAt(stops, 3, 7.0, rgb);
	AssertEq("past the end: clamped", rgb[2], 0xFF);
	Titan_GradientAt(stops, 0, 0.5, rgb);
	AssertEq("no stops: white", rgb[1], 0xFF);
}

void Test_GradientRuns()
{
	AssertEq("no room: one run (the tag's own code)", NameTags_GradientRuns(0), 1);
	AssertEq("negative room: one run", NameTags_GradientRuns(-20), 1);
	AssertEq("13 bytes: one more switch", NameTags_GradientRuns(13), 2);
	AssertEq("14 bytes: two more", NameTags_GradientRuns(14), 3);
	AssertEq("capped", NameTags_GradientRuns(500), NAME_TAG_GRADIENT_RUNS);
}

void Test_GradientCodes()
{
	int redBlu[2] = { 0xFF0000, 0x0000FF };
	char out[160];
	AssertEq("two letters: two switches", NameTags_GradientCodes("Ab", redBlu, 2, 10, out, sizeof(out)), 2);
	AssertStrEq("first letter first stop, last letter last stop", out, "\x07FF0000A\x070000FFb");
	NameTags_GradientCodes("A b", redBlu, 2, 10, out, sizeof(out));
	AssertStrEq("spaces take no switch", out, "\x07FF0000A \x070000FFb");
	NameTags_GradientCodes("abcd", redBlu, 2, 2, out, sizeof(out));
	AssertStrEq("fewer runs than letters: letters share a run", out, "\x07FF0000ab\x070000FFcd");
	NameTags_GradientCodes("abc", redBlu, 2, 1, out, sizeof(out));
	AssertStrEq("one run: the first stop", out, "\x07FF0000abc");
	int three[3] = { 0xFF0000, 0x00FF00, 0x0000FF };
	NameTags_GradientCodes("abc", three, 3, 10, out, sizeof(out));
	AssertStrEq("the middle letter takes the middle stop", out, "\x07FF0000a\x0700FF00b\x070000FFc");
	NameTags_GradientCodes("\xC3\xA9t\xC3\xA9", redBlu, 2, 10, out, sizeof(out));
	AssertStrEq("UTF-8 letters stay whole", out, "\x07FF0000\xC3\xA9\x07800080t\x070000FF\xC3\xA9");
	AssertEq("no letters: no switch", NameTags_GradientCodes("   ", redBlu, 2, 10, out, sizeof(out)), 0);
	AssertStrEq("no letters: the words alone", out, "   ");
}

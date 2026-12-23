// Tests of the item style rules (titan-items/style-pure.sp, #1678): the packed
// rows of the styles a copy offers, and the menu info of a choice.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-items/style-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-items style",
	author = "Titan",
	description = "SourceMod tests of titan-items/style-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-items-style");
	Tests_Run("Style_Pack", Test_Pack);
	Tests_Run("Style_Row", Test_Row);
	Tests_Run("Style_Info", Test_Info);
	Tests_End();
}

void Test_Pack()
{
	char pack[STYLE_PACK_LEN];
	AssertTrue("first style", Style_Pack(pack, sizeof(pack), "level", "Level hidden", "Show level", false));
	AssertStrEq("one row", pack, "level;Level hidden;Show level;0");
	AssertTrue("second style", Style_Pack(pack, sizeof(pack), "still", "Moving colours", "Still colours", true));
	AssertStrEq("two rows", pack, "level;Level hidden;Show level;0|still;Moving colours;Still colours;1");
	AssertTrue("third style", Style_Pack(pack, sizeof(pack), "quiet", "Full effect", "No effect", false));
	AssertFalse("a style without words", Style_Pack(pack, sizeof(pack), "gone", "", "On", false));

	char small[24];
	AssertFalse("no room", Style_Pack(small, sizeof(small), "level", "Level hidden", "Show level", false));
	AssertStrEq("nothing half written", small, "");

	char odd[STYLE_PACK_LEN];
	Style_Pack(odd, sizeof(odd), "level", "Level; hidden", "Show | level", false);
	AssertStrEq("separators taken out", odd, "level;Level hidden;Show  level;0");
}

void Test_Row()
{
	char id[STYLE_ID_LEN], off[STYLE_WORDS_LEN], on[STYLE_WORDS_LEN];
	bool isOn = true;
	AssertFalse("no styles", Style_Row("", 0, id, sizeof(id), off, sizeof(off), on, sizeof(on), isOn));
	char pack[STYLE_PACK_LEN] = "level;Level hidden;Show level;0|still;Moving colours;Still colours;1";
	AssertTrue("first", Style_Row(pack, 0, id, sizeof(id), off, sizeof(off), on, sizeof(on), isOn));
	AssertStrEq("first id", id, "level");
	AssertStrEq("first default", off, "Level hidden");
	AssertStrEq("first other choice", on, "Show level");
	AssertFalse("first is off", isOn);
	AssertTrue("second", Style_Row(pack, 1, id, sizeof(id), off, sizeof(off), on, sizeof(on), isOn));
	AssertStrEq("second id", id, "still");
	AssertTrue("second is on", isOn);
	AssertFalse("past the last", Style_Row(pack, 2, id, sizeof(id), off, sizeof(off), on, sizeof(on), isOn));
	AssertFalse("far past the last", Style_Row(pack, STYLE_ROWS_MAX, id, sizeof(id), off, sizeof(off), on, sizeof(on), isOn));
}

void Test_Info()
{
	char info[64], style[STYLE_ID_LEN], id[32];
	bool on;
	Style_Info("level", true, "66b0c0ffee0123456789abcd", info, sizeof(info));
	AssertStrEq("info", info, "level|1|66b0c0ffee0123456789abcd");
	AssertTrue("read back", Style_ReadInfo(info, style, sizeof(style), on, id, sizeof(id)));
	AssertStrEq("style", style, "level");
	AssertTrue("on", on);
	AssertStrEq("inventory id", id, "66b0c0ffee0123456789abcd");
	AssertFalse("not an info", Style_ReadInfo("level", style, sizeof(style), on, id, sizeof(id)));
}

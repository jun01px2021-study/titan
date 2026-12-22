// Tests of titan-players' look report logic (titan-players/look_pure.sp): class
// names, model paths, attribute ranges, order and fingerprint of a look; and the
// x10 / x1000 mod credit and the key commands of !help (titan-players/help_pure.sp);
// and the AFK name tag on long names (titan-players/name_pure.sp, #1451). Run by
// `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <tf2>

#include "harness.sp"
#include "../titan-players/look_pure.sp"
#include "../titan-players/help_pure.sp"
#include "../titan-players/name_pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-players",
	author = "Titan",
	description = "SourceMod tests of the pure files of titan-players",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-players");
	Tests_Run("Look_ClassName", Test_ClassName);
	Tests_Run("Look_ModelPath", Test_ModelPath);
	Tests_Run("LookEntry.Attribute", Test_Attribute);
	Tests_Run("Look_Fingerprint", Test_Fingerprint);
	Tests_Run("Help_ModCredit", Test_ModCredit);
	Tests_Run("Help_KeyLine", Test_KeyLine);
	Tests_Run("AFK tag, 31 byte name", Test_AfkLongName);
	Tests_Run("AFK tag, cut inside a character", Test_AfkSymbols);
	Tests_Run("AFK tag, real rename while AFK", Test_AfkRename);
	Tests_Run("AFK tag, short name or none remembered", Test_AfkShortName);
	Tests_End();
}

void Test_AfkLongName()
{
	char full[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZ12345";
	char tagged[MAX_NAME_LENGTH], name[MAX_NAME_LENGTH];
	AssertEq("fills the name", strlen(full), NAME_ENGINE_BYTES);
	Name_Tag(full, tagged, sizeof(tagged));
	AssertStrEq("tagged and cut", tagged, "AFK | ABCDEFGHIJKLMNOPQRSTUVWXY");
	AssertEq("fits TF2", strlen(tagged), NAME_ENGINE_BYTES);
	// The website and both sides of the chat line see one name: the full one.
	strcopy(name, sizeof(name), tagged);
	Name_Resolve(name, sizeof(name), full);
	AssertStrEq("resolves to the full name", name, full);
	strcopy(name, sizeof(name), full);
	Name_Resolve(name, sizeof(name), full);
	AssertStrEq("the full name stays", name, full);
	strcopy(name, sizeof(name), tagged);
	AssertTrue("was tagged", Name_Untag(name, sizeof(name), full));
	AssertStrEq("restored on return", name, full);
}

void Test_AfkSymbols()
{
	// Ten stars of 3 bytes: the tag leaves 25 bytes, eight stars and one byte.
	char full[] = "★★★★★★★★★★";
	char tagged[MAX_NAME_LENGTH], name[MAX_NAME_LENGTH];
	Name_Tag(full, tagged, sizeof(tagged));
	AssertStrEq("only whole characters", tagged, "AFK | ★★★★★★★★");
	strcopy(name, sizeof(name), tagged);
	Name_Resolve(name, sizeof(name), full);
	AssertStrEq("resolves to the full name", name, full);
	// TF2's own cut, with the first byte of the ninth star left.
	FormatEx(name, sizeof(name), "%s%s", AFK_PREFIX, full);
	name[NAME_ENGINE_BYTES] = '\0';
	AssertFalse("a different text", StrEqual(name, tagged));
	Name_Resolve(name, sizeof(name), full);
	AssertStrEq("a raw cut resolves too", name, full);
}

void Test_AfkRename()
{
	char full[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZ12345";
	char from[MAX_NAME_LENGTH], to[MAX_NAME_LENGTH];
	Name_Tag(full, from, sizeof(from));
	strcopy(to, sizeof(to), "Someone Else");
	Name_Resolve(from, sizeof(from), full);
	Name_Resolve(to, sizeof(to), full);
	AssertStrEq("from the old name", from, full);
	AssertStrEq("to the new one", to, "Someone Else");
	AssertFalse("so the line shows", StrEqual(from, to));
	AssertFalse("no tag, no restore", Name_Untag(to, sizeof(to), full));
	AssertStrEq("the new name is kept", to, "Someone Else");
	strcopy(to, sizeof(to), "AFK | Someone Else");
	AssertTrue("a new name with the tag", Name_Untag(to, sizeof(to), full));
	AssertStrEq("is not the old name", to, "Someone Else");
	// Another name that only starts the same is not the cut form.
	strcopy(to, sizeof(to), "AFK | ABCDEF");
	Name_Resolve(to, sizeof(to), full);
	AssertStrEq("a shorter name stays short", to, "ABCDEF");
}

void Test_AfkShortName()
{
	char tagged[MAX_NAME_LENGTH], name[MAX_NAME_LENGTH];
	Name_Tag("Scout", tagged, sizeof(tagged));
	AssertStrEq("tagged whole", tagged, "AFK | Scout");
	AssertTrue("has the tag", Name_HasTag(tagged));
	AssertFalse("a name about AFK has none", Name_HasTag("Not AFK | me"));
	strcopy(name, sizeof(name), tagged);
	Name_Resolve(name, sizeof(name), "Scout");
	AssertStrEq("back", name, "Scout");
	strcopy(name, sizeof(name), tagged);
	Name_Resolve(name, sizeof(name), "");
	AssertStrEq("nothing remembered: only the tag goes", name, "Scout");
}

void Test_ModCredit()
{
	char line[HELP_CREDIT_LEN];
	AssertEq("x1000 has a credit", Help_ModCredit("x1000", line, sizeof(line)), true);
	AssertEq("names the x1000 mod", StrContains(line, "TF2x1000 mod") != -1, true);
	AssertEq("credits Wliu", StrContains(line, "Wliu") != -1, true);
	AssertEq("x10 has a credit", Help_ModCredit("x10", line, sizeof(line)), true);
	AssertEq("names the x10 mod", StrContains(line, "TF2x10 mod") != -1, true);
	AssertEq("no Steam group ad", StrContains(line, "group", false) == -1 && StrContains(line, "steamcommunity", false) == -1, true);
	AssertEq("other modes have none", Help_ModCredit("mvm", line, sizeof(line)), false);
	AssertStrEq("other modes give an empty line", line, "");

	AssertEq("two mods", Help_ModCount(), 2);
	char mode[HELP_MOD_LEN];
	char cvar[32];
	Help_ModAt(0, mode, sizeof(mode), cvar, sizeof(cvar));
	AssertStrEq("x1000 checked first", mode, "x1000");
	AssertStrEq("x1000 cvar", cvar, "tf2x1000_enabled");
	Help_ModAt(1, mode, sizeof(mode), cvar, sizeof(cvar));
	AssertStrEq("x10 cvar", cvar, "tf2x10_enabled");
	for (int i = 0; i < Help_ModCount(); i++)
	{
		Help_ModAt(i, mode, sizeof(mode), cvar, sizeof(cvar));
		AssertEq("every listed mod has a credit", Help_ModCredit(mode, line, sizeof(line)), true);
	}
}

void Test_KeyLine()
{
	char line[128], name[HELP_KEY_LEN];
	Help_KeyLine("sm_today", "Open the today menu", line, sizeof(line));
	AssertStrEq("chat name and description", line, "!today: Open the today menu");
	Help_KeyLine("sm_contract", "Open the ConTracker: take contracts for rewards.", line, sizeof(line));
	AssertStrEq("closing period dropped", line, "!contract: Open the ConTracker: take contracts for rewards");
	Help_KeyLine("sm_rank", "", line, sizeof(line));
	AssertStrEq("bare name without a description", line, "!rank");
	Help_ChatName("bc", name, sizeof(name));
	AssertStrEq("console names stay", name, "bc");
	AssertEq("fits one page", Help_KeyCount() >= 1 && Help_KeyCount() <= 7, true);
	Help_KeyAt(0, name, sizeof(name));
	AssertStrEq("today first", name, "sm_today");
	AssertEq("index of a key, any case", Help_KeyIndex("SM_SHOP") >= 0, true);
	AssertEq("not a key", Help_KeyIndex("sm_help"), -1);
}

void Test_ClassName()
{
	char name[16];
	Look_ClassName(view_as<int>(TFClass_DemoMan), name, sizeof(name));
	AssertStrEq("demoman", name, "demoman");
	Look_ClassName(view_as<int>(TFClass_Heavy), name, sizeof(name));
	AssertStrEq("heavy", name, "heavy");
	Look_ClassName(view_as<int>(TFClass_Engineer), name, sizeof(name));
	AssertStrEq("engineer", name, "engineer");
	Look_ClassName(view_as<int>(TFClass_Unknown), name, sizeof(name));
	AssertStrEq("no class", name, "");
}

void Test_ModelPath()
{
	char path[LOOK_MODEL_LEN];
	Look_ModelPath("models/player/items/soldier/soldier_officer.mdl", path, sizeof(path));
	AssertStrEq("stripped", path, "player/items/soldier/soldier_officer");
	Look_ModelPath("", path, sizeof(path));
	AssertStrEq("no model", path, "");
	Look_ModelPath("models/.mdl", path, sizeof(path));
	AssertStrEq("no name", path, "");
	Look_ModelPath("models/a b.mdl", path, sizeof(path));
	AssertStrEq("refused character", path, "");
	char tiny[8];
	Look_ModelPath("models/player/long.mdl", tiny, sizeof(tiny));
	AssertStrEq("too long is left out, not cut", tiny, "");
}

void Test_Attribute()
{
	LookEntry entry;
	entry.Reset();
	AssertEq("style unknown", entry.style, -1);
	entry.Attribute(LOOK_ATTRIB_EFFECT, 13.0);
	entry.Attribute(LOOK_ATTRIB_PAINT, 12073019.0);
	entry.Attribute(LOOK_ATTRIB_PAINT_BLU, 5801378.0);
	entry.Attribute(LOOK_ATTRIB_STYLE, 0.0);
	entry.Attribute(2, 5.0);
	AssertEq("effect", entry.effect, 13);
	AssertEq("paint", entry.paint, 12073019);
	AssertEq("BLU paint", entry.paint2, 5801378);
	AssertEq("style", entry.style, 0);
	entry.Attribute(LOOK_ATTRIB_PAINT, 1.0e30);
	AssertEq("out of range", entry.paint, 0);
	entry.Attribute(LOOK_ATTRIB_EFFECT, -1.0);
	AssertEq("negative", entry.effect, 0);
}

void Test_Fingerprint()
{
	LookEntry a[LOOK_ITEMS_MAX];
	LookEntry b[LOOK_ITEMS_MAX];
	for (int i = 0; i < 3; i++)
	{
		a[i].Reset();
		b[i].Reset();
		a[i].def = 100 + i;
		b[i].def = 102 - i;
	}
	Look_Sort(a, 3);
	Look_Sort(b, 3);
	AssertEq("sorted first", b[0].def, 100);
	AssertEq("sorted last", b[2].def, 102);
	AssertEq("same items, other order", Look_Fingerprint(a, 3), Look_Fingerprint(b, 3));
	b[1].paint = 12073019;
	AssertEq("another paint is another look", Look_Fingerprint(a, 3) == Look_Fingerprint(b, 3), false);
	b[1].paint = 0;
	strcopy(b[1].model, LOOK_MODEL_LEN, "player/items/hat_s1");
	AssertEq("another style is another look", Look_Fingerprint(a, 3) == Look_Fingerprint(b, 3), false);
	AssertEq("fewer items is another look", Look_Fingerprint(a, 3) == Look_Fingerprint(a, 2), false);
}

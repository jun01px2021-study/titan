// Tests of titan-players' look report logic (titan-players/look_pure.sp): class
// names, model paths, attribute ranges, order and fingerprint of a look; and the
// x10 / x1000 mod credit and the command pages of !help (titan-players/help_pure.sp). Run by
// `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <tf2>

#include "harness.sp"
#include "../titan-players/look_pure.sp"
#include "../titan-players/help_pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-players",
	author = "Titan",
	description = "SourceMod tests of titan-players/look_pure.sp",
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
	Tests_Run("Help_ItemAt", Test_HelpItems);
	Tests_End();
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

void Test_HelpItems()
{
	char action[64], label[HELP_LABEL_LEN], command[HELP_KEY_LEN], chat[HELP_KEY_LEN], name[32];
	Help_SectionName(HELP_SECTION_INTRO, name, sizeof(name));
	AssertStrEq("introduction first", name, "Introduction");
	Help_SectionName(HELP_SECTION_ALL, name, sizeof(name));
	AssertStrEq("full list last", name, "Full Command List");
	AssertEq("seven pages: keys 1-7 of the hub", HELP_SECTIONS, 7);

	Help_ItemCommand("cmd:sm_shop", command, sizeof(command));
	AssertStrEq("command of a cmd: action", command, "sm_shop");
	Help_ItemCommand("run:sm_rtv", command, sizeof(command));
	AssertStrEq("command of a run: action", command, "sm_rtv");

	int keys = 0;
	bool wellFormed = true, named = true, onCommandPage = true;
	for (int i = 0; i < Help_ItemCount(); i++)
	{
		int section = Help_ItemAt(i, action, sizeof(action), label, sizeof(label));
		if (section == HELP_SECTION_KEY)
		{
			keys++;
		}
		onCommandPage = onCommandPage && section >= HELP_SECTION_KEY && section <= HELP_SECTION_PLUS;
		wellFormed = wellFormed && (strncmp(action, "cmd:sm_", 7) == 0 || strncmp(action, "run:sm_", 7) == 0);
		Help_ItemCommand(action, command, sizeof(command));
		Format(chat, sizeof(chat), "!%s", command[3]);
		named = named && (StrContains(label, chat) == 0 || (StrContains(label, " / ") != -1 && StrContains(label, chat) != -1));
	}
	AssertEq("every entry is on a command page", onCommandPage, true);
	AssertEq("every action runs an sm_ command", wellFormed, true);
	AssertEq("every line names its command as typed in chat", named, true);
	AssertEq("key commands fit one page", keys, 7);
	Help_ItemAt(0, action, sizeof(action), label, sizeof(label));
	AssertStrEq("server hop first", action, "cmd:sm_hop");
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

// Tests of the shared text helper (titan/common/fit, #1679): what it shortens
// and in which order, long and multi-byte names, colour codes, and full menus.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include <titan/common/fit>

public Plugin myinfo =
{
	name = "Titan tests: text helper",
	author = "Titan",
	description = "SourceMod tests of titan/common/fit",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-fit");
	Tests_Run("under the limit", Test_Under);
	Tests_Run("long names first", Test_Names);
	Tests_Run("the longest name first", Test_Longest);
	Tests_Run("descriptions, then filler", Test_Order);
	Tests_Run("a removed line leaves no gap", Test_Line);
	Tests_Run("multi-byte names", Test_MultiByte);
	Tests_Run("colour codes", Test_Codes);
	Tests_Run("only fixed text", Test_Fixed);
	Tests_Run("a contract hint", Test_Hint);
	Tests_Run("a full menu", Test_Menu);
	Tests_Run("a menu with pages", Test_MenuPages);
	Tests_End();
}

void Test_Under()
{
	char text[128];
	FormatEx(text, sizeof(text), FIT_NAME ... " %d/%d" ... FIT_FILLER, "Rocket Launcher", 3, 10, " so far");
	AssertTrue("fits", Titan_FitText(text, sizeof(text), 60, "under"));
	AssertStrEq("nothing changes", text, "Rocket Launcher 3/10 so far");
	FormatEx(text, sizeof(text), FIT_NAME ... " 1/2", "Exact");
	AssertTrue("fits exactly", Titan_FitText(text, sizeof(text), 9, "exact"));
	AssertStrEq("the marks do not count", text, "Exact 1/2");
}

void Test_Names()
{
	char text[128];
	FormatEx(text, sizeof(text), FIT_NAME ... " %d/%d\n" ... FIT_DETAIL ... FIT_FILLER, "The Extraordinarily Long Contract", 7, 25, "Win rounds", " today");
	AssertTrue("fits", Titan_FitText(text, sizeof(text), 45, "names"));
	AssertStrEq("only the name is shorter", text, "The Extraordinarily... 7/25\nWin rounds today");
}

void Test_Longest()
{
	char text[128];
	FormatEx(text, sizeof(text), FIT_NAME ... " on " ... FIT_NAME, "Killstreak Rocket Launcher", "cp_dustbowl");
	AssertTrue("fits", Titan_FitText(text, sizeof(text), 34, "longest"));
	AssertStrEq("the short name stays whole", text, "Killstreak Rocke... on cp_dustbowl");
}

void Test_Order()
{
	char text[256];
	FormatEx(text, sizeof(text), FIT_NAME ... " 5/9\n" ... FIT_DETAIL ... "\nE: accept" ... FIT_FILLER,
		"Contract Name", "Destroy buildings with any melee weapon", " it now");
	AssertTrue("fits", Titan_FitText(text, sizeof(text), 60, "detail"));
	AssertStrEq("the description is shorter", text, "Contract Name 5/9\nDestroy buildings with...\nE: accept it now");

	FormatEx(text, sizeof(text), FIT_NAME ... " 5/9\n" ... FIT_DETAIL ... "\nE: accept" ... FIT_FILLER,
		"Contract Name", "Destroy buildings with any melee weapon", " it now");
	AssertTrue("fits", Titan_FitText(text, sizeof(text), 46, "filler"));
	AssertStrEq("then the filler goes", text, "Contract Name 5/9\nDestroy buil...\nE: accept");
}

void Test_Line()
{
	char text[256];
	FormatEx(text, sizeof(text), "Progress 5/9\n" ... FIT_DETAIL ... "\nE: accept", "Destroy buildings with any melee weapon");
	AssertTrue("fits", Titan_FitText(text, sizeof(text), 24, "line"));
	AssertStrEq("progress and key stay", text, "Progress 5/9\nE: accept");
}

/** True when `text` holds only whole UTF-8 characters. */
static bool WholeCharacters(const char[] text)
{
	int i = 0;
	while (text[i] != '\0')
	{
		int c = text[i] & 0xFF;
		int want = c >= 0xF0 ? 4 : c >= 0xE0 ? 3 : c >= 0xC0 ? 2 : 1;
		if ((c >= 0x80 && c < 0xC0) || Titan_WrapCharBytes(text, i) != want)
		{
			return false;
		}
		i += want;
	}
	return true;
}

void Test_MultiByte()
{
	char text[128];
	FormatEx(text, sizeof(text), FIT_NAME ... " 3/5", "玩家玩家玩家玩家");
	AssertTrue("Chinese fits", Titan_FitText(text, sizeof(text), 20, "chinese"));
	AssertStrEq("four characters stay", text, "玩家玩家... 3/5");

	for (int limit = 12; limit < 45; limit++)
	{
		FormatEx(text, sizeof(text), FIT_NAME ... " 3/5", "a★😀é玩★😀é玩★😀é玩");
		AssertTrue("fits at every limit", Titan_FitText(text, sizeof(text), limit, "symbols"));
		AssertTrue("under the limit", strlen(text) <= limit);
		AssertTrue("no split character", WholeCharacters(text));
		AssertTrue("progress stays", StrContains(text, " 3/5") == strlen(text) - 4);
	}
}

void Test_Codes()
{
	char text[128];
	FormatEx(text, sizeof(text), FIT_NAME ... " 3/5", "Player \x07FF4040Red Name Here");
	AssertTrue("fits", Titan_FitText(text, sizeof(text), 20, "code"));
	AssertStrEq("the code is dropped whole", text, "Player... 3/5");
}

void Test_Fixed()
{
	char text[64];
	strcopy(text, sizeof(text), "Press E 玩家玩家");
	AssertFalse("cannot fit", Titan_FitText(text, sizeof(text), 12, "fixed"));
	AssertStrEq("cut at a whole character", text, "Press E 玩");
}

void Test_Hint()
{
	char name[200];
	for (int i = 0; i < 49; i++)
	{
		StrCat(name, sizeof(name), "Name");
	}
	char text[512];
	FormatEx(text, sizeof(text), FIT_NAME ... "\n \nPlay on " ... FIT_NAME ... "\n \n%d/%d, %d:%02d left\n \nPress %s to accept",
		name, name, 12, 40, 5, 7, "F1");
	AssertTrue("fits", Titan_FitText(text, sizeof(text), TITAN_LIMIT_KEYHINT, "hint"));
	AssertTrue("under the limit", strlen(text) <= TITAN_LIMIT_KEYHINT);
	AssertTrue("progress and timer", StrContains(text, "12/40, 5:07 left") != -1);
	AssertTrue("the key", StrContains(text, "Press F1 to accept") != -1);
	AssertTrue("the map line", StrContains(text, "\nPlay on Name") != -1);
}

public int Handler_None(Menu menu, MenuAction action, int param1, int param2)
{
	return 0;
}

/** Bytes of one page as SourceMod draws it, without the keys under the items. */
static int PageBytes(Menu menu, int first, int last)
{
	char text[512];
	char info[64];
	int style;
	menu.GetTitle(text, sizeof(text));
	int bytes = strlen(text) + 1;
	for (int i = first; i < last; i++)
	{
		menu.GetItem(i, info, sizeof(info), style, text, sizeof(text));
		bytes += strlen(text) + 6;
	}
	return bytes;
}

void Test_Menu()
{
	Menu menu = new Menu(Handler_None);
	menu.SetTitle("Cart\nBalance: 1234 coins\n" ... FIT_NAME, "Sold by a player with a rather long name");
	char row[256];
	char info[16];
	for (int i = 0; i < 7; i++)
	{
		FormatEx(row, sizeof(row), FIT_NAME ... " x%d, %d coins",
			"Strange Professional Killstreak Australium Rocket Launcher of the Titans, Festivized", i + 1, 1000 + i);
		IntToString(i, info, sizeof(info));
		menu.AddItem(info, row, i == 6 ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	}
	AssertTrue("fits", Titan_FitMenu(menu, "menu"));
	AssertEq("no item is lost", menu.ItemCount, 7);
	AssertTrue("under the limit", PageBytes(menu, 0, 7) <= TITAN_LIMIT_MENU);
	for (int i = 0; i < 7; i++)
	{
		char want[32];
		int style;
		menu.GetItem(i, info, sizeof(info), style, row, sizeof(row));
		AssertEq("the order stays", StringToInt(info), i);
		AssertEq("the style stays", style, i == 6 ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
		FormatEx(want, sizeof(want), "... x%d, %d coins", i + 1, 1000 + i);
		AssertTrue("price and amount stay", StrContains(row, want) != -1);
		AssertTrue("no marks", StrContains(row, "\x10") == -1 && StrContains(row, "\x13") == -1);
	}
	menu.GetTitle(row, sizeof(row));
	AssertTrue("the balance stays", StrContains(row, "Balance: 1234 coins\nSold by") != -1);
	delete menu;
}

void Test_MenuPages()
{
	Menu menu = new Menu(Handler_None);
	menu.SetTitle("Maps");
	char row[256];
	char info[16];
	for (int i = 0; i < 16; i++)
	{
		FormatEx(row, sizeof(row), FIT_NAME ... " %d/32",
			i < 7 ? "cp_short" : "workshop/a_very_long_map_name_that_goes_on_and_on_until_it_is_far_too_long_b12", i);
		IntToString(i, info, sizeof(info));
		menu.AddItem(info, row);
	}
	AssertTrue("fits", Titan_FitMenu(menu, "pages"));
	AssertEq("no item is lost", menu.ItemCount, 16);
	int style;
	menu.GetItem(0, info, sizeof(info), style, row, sizeof(row));
	AssertStrEq("the first page does not change", row, "cp_short 0/32");
	menu.GetItem(15, info, sizeof(info), style, row, sizeof(row));
	AssertStrEq("nor does the last one, which has room", row,
		"workshop/a_very_long_map_name_that_goes_on_and_on_until_it_is_far_too_long_b12 15/32");
	menu.GetItem(9, info, sizeof(info), style, row, sizeof(row));
	AssertTrue("the players stay", StrContains(row, "... 9/32") != -1);
	AssertTrue("under the limit", PageBytes(menu, 7, 14) <= TITAN_LIMIT_MENU);
	delete menu;
}

// The lists of titan-players with text after their command (lists_pure.sp,
// titantf/titan#1915): what fits, in which order, rows that fit the screen and
// the page a list opens on. Part of test-titan-players.sp.

#include "../titan-players/lists_pure.sp"

void Lists_RunTests()
{
	Tests_Run("Lists_Find", Test_ListsFind);
	Tests_Run("Lists_First", Test_ListsFirst);
	Tests_Run("Lists_Row", Test_ListsRow);
	Tests_Run("Lists_PageOf", Test_ListsPageOf);
}

void Test_ListsFind()
{
	ArrayList names = new ArrayList(ByteCountToCells(LISTS_NAME_LEN));
	ArrayList hits = new ArrayList();
	names.PushString("Chat Paint");
	names.PushString("Hats on buildings");
	names.PushString("Radio volume|music|sound");
	names.PushString("Your hat");
	AssertEq("hat: three rows", Lists_Find(names, "hat", hits), 3);
	AssertEq("a word that starts so first", hits.Get(0), 1);
	AssertEq("the next one keeps its order", hits.Get(1), 3);
	AssertEq("inside a word last", hits.Get(2), 0);
	AssertEq("another name of a row", Lists_Find(names, "MUSIC", hits), 1);
	AssertEq("is that row", hits.Get(0), 2);
	AssertEq("without the s", Lists_Find(names, "radios", hits), 1);
	AssertEq("nothing fits", Lists_Find(names, "weapon", hits), 0);
	delete names;
	delete hits;
}

void Test_ListsFirst()
{
	AssertEq("same place", Lists_First(14, 20), 14);
	AssertEq("a shorter list opens on its last page", Lists_First(14, 14), 7);
	AssertEq("an empty list", Lists_First(7, 0), 0);
	AssertEq("never below 0", Lists_First(-1, 5), 0);
}

void Test_ListsRow()
{
	char row[192];
	Lists_Row(row, sizeof(row), "#1 ", "Heavy", "  12.5 h");
	AssertStrEq("a short name stays", row, "#1 Heavy  12.5 h");
	Lists_Row(row, sizeof(row), "#1 ", "A very long name of a player here", "  12.5 h");
	AssertTrue("a long name is cut", strlen(row) <= TITAN_MENU_WIDTH + 2);
	AssertTrue("the hours stay", StrContains(row, "  12.5 h") != -1);
}

void Test_ListsPageOf()
{
	AssertEq("place 1", Lists_PageOf("1", 6, 16), 0);
	AssertEq("place 7", Lists_PageOf("7", 6, 16), 1);
	AssertEq("place 100", Lists_PageOf("#100", 6, 16), 16);
	AssertEq("past the end", Lists_PageOf("5000", 6, 16), 16);
	AssertEq("a country", Lists_PageOf("de", 6, 16), -1);
	AssertEq("no place 0", Lists_PageOf("0", 6, 16), -1);
}

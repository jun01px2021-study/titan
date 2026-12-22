// Tests of the pages of titan-hud's right side panel (#1413: titan-hud/pages.sp
// and page-turn.sp): whole blocks, the 255-byte limit with long and non-Latin
// names, "+N more" and the rotation. Part of test-titan-hud.sp, which includes it.

static void PushLine(ArrayList lines, int order, const char[] owner, const char[] text)
{
	PanelLine line;
	line.order = order;
	strcopy(line.owner, sizeof(line.owner), owner);
	strcopy(line.text, sizeof(line.text), text);
	lines.PushArray(line, sizeof(line));
}

static ArrayList SampleLines()
{
	ArrayList lines = new ArrayList(sizeof(PanelLine));
	PushLine(lines, 200, "challenges", "C\n");
	PushLine(lines, 100, "zeta", "Z\n");
	PushLine(lines, 100, "alpha", "A\n");
	PushLine(lines, 120, "empty", "");
	return lines;
}

void Test_PanelFind()
{
	ArrayList lines = SampleLines();
	AssertEq("owner and order", Panel_Find(lines, "zeta", 100), 1);
	AssertEq("same owner, other order", Panel_Find(lines, "zeta", 200), -1);
	AssertEq("unknown owner", Panel_Find(lines, "nobody", 100), -1);
	delete lines;
}

/** Owner lines (or none) as blocks. */
static ArrayList Blocks(ArrayList lines, const char[] spectators = "")
{
	ArrayList blocks = new ArrayList(sizeof(PanelBlock));
	Panel_BuildBlocks(lines, spectators, blocks);
	return blocks;
}

static void ShowAll(ArrayList lines, const char[] spectators, bool stuck, char[] out, int maxlen)
{
	ArrayList blocks = Blocks(lines, spectators);
	Panel_ShowAll(blocks, stuck, out, maxlen);
	delete blocks;
}

/** A block of `bytes` bytes that starts with `name` and ends in a blank line. */
static void Filler(const char[] name, int bytes, char[] out, int maxlen)
{
	strcopy(out, maxlen, name);
	StrCat(out, maxlen, "\n");
	while (strlen(out) < bytes - 3)
	{
		StrCat(out, maxlen, "x");
	}
	StrCat(out, maxlen, "\n \n");
}

static void PushFiller(ArrayList lines, int order, const char[] name, int bytes)
{
	char text[512];
	Filler(name, bytes, text, sizeof(text));
	PushLine(lines, order, name, text);
}

#define TEAM_TEXT "Team Contracts\nTeam mission  12:34\nReward: 3,500 XP + consumables or items\n \nDeal damage\nGoal 50,000 (24 players)\n10,000 / 12,000\n \n"

/** Three pages of one block each. */
static ArrayList ThreeLines(int progress)
{
	ArrayList lines = new ArrayList(sizeof(PanelLine));
	char text[256];
	PushFiller(lines, 20, "one", 200);
	PushFiller(lines, 21, "two", 200);
	Format(text, sizeof(text), "three\n%d/50\n", progress);
	while (strlen(text) < 200)
	{
		StrCat(text, sizeof(text), "y");
	}
	StrCat(text, sizeof(text), "\n \n");
	PushLine(lines, 22, "three", text);
	return lines;
}

/** One second of the rotation: the page shown (from 0) at `now`. */
static int Turn(PanelTurn turn, ArrayList seen, int progress, float now, int interval = 8)
{
	ArrayList lines = ThreeLines(progress);
	ArrayList blocks = Blocks(lines);
	ArrayList pages = new ArrayList(sizeof(PanelPage));
	Panel_Layout(blocks, false, pages);
	int page = Panel_Turn(blocks, pages, turn, seen, now, interval);
	delete pages;
	delete blocks;
	delete lines;
	return page;
}

void Test_PanelBlocks()
{
	char text[PANEL_MAX_PAGE];
	ArrayList lines = SampleLines();
	ShowAll(lines, "1 Spectator \n", false, text, sizeof(text));
	AssertStrEq("ordered, spectators before order > 150", text, "A\nZ\n1 Spectator \nC\n");
	ShowAll(lines, "", false, text, sizeof(text));
	AssertStrEq("no spectators", text, "A\nZ\nC\n");
	PanelLine first;
	lines.GetArray(0, first, sizeof(first));
	AssertEq("the owner list keeps its order", first.order, 200);
	delete lines;

	ShowAll(null, "S\n", true, text, sizeof(text));
	AssertStrEq("no lines: spectators after the stuck hint", text, PANEL_STUCK ... "S\n");
	ShowAll(null, "", false, text, sizeof(text));
	AssertStrEq("nothing to show", text, "");

	lines = new ArrayList(sizeof(PanelLine));
	PushLine(lines, 10, "missions", "M\n");
	ShowAll(lines, "S\n", false, text, sizeof(text));
	AssertStrEq("spectators last when every line is early", text, "M\nS\n");
	delete lines;

	lines = new ArrayList(sizeof(PanelLine));
	PushLine(lines, 20, "challenges", "Same\n2/9\n(1h)\n \nSame\n40%\n \nCut off\n1/");
	ArrayList blocks = Blocks(lines);
	AssertEq("each challenge is a block, a cut one is left out", blocks.Length, 2);
	PanelBlock one, two;
	blocks.GetArray(0, one, sizeof(one));
	blocks.GetArray(1, two, sizeof(two));
	AssertStrEq("the first challenge", one.text, "Same\n2/9\n(1h)\n \n");
	AssertStrEq("the second, safe for a key hint", two.text, "Same\n40％\n \n");
	AssertFalse("one name, two keys", StrEqual(one.key, two.key));
	delete blocks;
	delete lines;

	AssertEq("a timer keeps its size from 10 to 9", Panel_Measure("0:10"), Panel_Measure("0:9"));
}

void Test_PanelPages()
{
	char text[PANEL_MAX_PAGE], expected[PANEL_MAX_PAGE], filler[PANEL_MAX_PAGE];
	ArrayList pages = new ArrayList(sizeof(PanelPage));

	ArrayList blocks = Blocks(null);
	Panel_Layout(blocks, false, pages);
	AssertEq("no blocks, no pages", pages.Length, 0);
	delete blocks;

	ArrayList lines = new ArrayList(sizeof(PanelLine));
	PushFiller(lines, 20, "one", 100);
	PushFiller(lines, 21, "two", 100);
	blocks = Blocks(lines);
	Panel_Layout(blocks, false, pages);
	AssertEq("everything fits on one page", pages.Length, 1);
	Panel_PageText(blocks, pages, 0, text, sizeof(text));
	AssertEq("one page has no page count", strlen(text), 200);
	delete blocks;

	PushFiller(lines, 22, "three", 100);
	blocks = Blocks(lines);
	Panel_Layout(blocks, false, pages);
	AssertEq("two blocks, then one", pages.Length, 2);
	Panel_PageText(blocks, pages, 1, text, sizeof(text));
	Filler("three", 100, expected, sizeof(expected));
	StrCat(expected, sizeof(expected), "2/2");
	AssertStrEq("whole blocks with the page count", text, expected);
	delete blocks;
	delete lines;

	// A running Team Contract and the stuck hint on every page, short when needed.
	lines = new ArrayList(sizeof(PanelLine));
	PushFiller(lines, 20, "one", 170);
	PushLine(lines, 21, "missions", TEAM_TEXT);
	PushFiller(lines, 22, "two", 170);
	blocks = Blocks(lines);
	Panel_Layout(blocks, true, pages);
	AssertEq("the whole Team Contract, then a page per block", pages.Length, 3);
	Panel_PageText(blocks, pages, 0, text, sizeof(text));
	strcopy(expected, sizeof(expected), PANEL_STUCK_SHORT ... TEAM_TEXT ... "1/3");
	AssertStrEq("the Team Contract's own page", text, expected);
	for (int i = 1; i < 3; i++)
	{
		Panel_PageText(blocks, pages, i, text, sizeof(text));
		Filler(i == 1 ? "one" : "two", 170, filler, sizeof(filler));
		Format(expected, sizeof(expected), "%s%s%s%d/3", PANEL_STUCK_SHORT, "Team Contracts\nTeam mission  12:34\n \n", filler, i + 1);
		AssertStrEq("both stay on top", text, expected);
		AssertTrue("within the limit", strlen(text) <= PANEL_ROOM);
	}
	delete blocks;
	delete lines;

	lines = new ArrayList(sizeof(PanelLine));
	PushFiller(lines, 20, "one", 80);
	PushFiller(lines, 21, "two", 80);
	PushLine(lines, 22, "missions", TEAM_TEXT);
	blocks = Blocks(lines);
	Panel_Layout(blocks, false, pages);
	AssertEq("the whole Team Contract fits beside each block", pages.Length, 2);
	Panel_PageText(blocks, pages, 1, text, sizeof(text));
	AssertEq("on top of the second page too", StrContains(text, TEAM_TEXT), 0);
	delete blocks;
	delete lines;
	delete pages;
}

/** Every page of long, non-Latin names is within the limit and holds only whole characters. */
void Test_PanelLimit()
{
	ArrayList lines = new ArrayList(sizeof(PanelLine));
	PushLine(lines, 20, "contracts", "Коллекционер шляп и перьев ★★★★★\nАдминистратор\nНанесите урон из ракетомёта (ещё 2)\n \n1d 4h\nMon 1:00 PM (due Tue 3:00 AM SGT)\n \n12.5％ (2/16)\n■■□□□□□□□□\n \n");
	PushLine(lines, 21, "challenges", "機械の軍団を倒せ、何度でも立ち上がれ\n9/10\n(3h)\n \n傭兵たちの長い長い夜\n1/5\n \nمحارب الروبوتات\n4/8\n \n");
	PushLine(lines, 23, "missions", TEAM_TEXT);
	PushLine(lines, 110, "supply", "★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★");
	ArrayList blocks = Blocks(lines, "2 Spectators\n漢字の名前\nИмя игрока\n \n");
	ArrayList pages = new ArrayList(sizeof(PanelPage));
	char text[PANEL_MAX_PAGE], clean[PANEL_MAX_PAGE];
	bool drawn[32];
	for (int stuck = 0; stuck < 2; stuck++)
	{
		Panel_Layout(blocks, stuck != 0, pages);
		AssertTrue("it rotates", pages.Length > 1);
		for (int i = 0; i < pages.Length; i++)
		{
			Panel_PageText(blocks, pages, i, text, sizeof(text));
			AssertTrue("a page is within 254 bytes", strlen(text) <= PANEL_ROOM);
			strcopy(clean, sizeof(clean), text);
			Titan_HintSafe(clean, sizeof(clean));
			AssertStrEq("a page has only whole characters", text, clean);
			PanelBlock block;
			for (int k = 0; k < blocks.Length; k++)
			{
				blocks.GetArray(k, block, sizeof(block));
				drawn[k] = drawn[k] || StrContains(text, block.text) != -1;
			}
		}
		for (int k = 0; k < blocks.Length; k++)
		{
			AssertTrue("every block is whole on some page", drawn[k]);
			drawn[k] = false;
		}
		Panel_ShowAll(blocks, stuck != 0, text, sizeof(text));
		AssertTrue("show all is within 254 bytes", strlen(text) <= PANEL_ROOM);
		AssertTrue("and says that more is left", StrContains(text, " more") != -1);
	}
	delete pages;
	delete blocks;
	delete lines;
}

void Test_PanelShowAll()
{
	char text[PANEL_MAX_PAGE], expected[PANEL_MAX_PAGE], filler[PANEL_MAX_PAGE];
	ArrayList lines = new ArrayList(sizeof(PanelLine));
	PushFiller(lines, 20, "one", 100);
	PushFiller(lines, 21, "two", 200);
	PushFiller(lines, 22, "three", 100);
	PushFiller(lines, 23, "four", 60);
	ShowAll(lines, "", false, text, sizeof(text));
	Filler("one", 100, expected, sizeof(expected));
	Filler("three", 100, filler, sizeof(filler));
	StrCat(expected, sizeof(expected), filler);
	StrCat(expected, sizeof(expected), "+2 more");
	AssertStrEq("the player's order, whole blocks, then what is left out", text, expected);
	delete lines;

	lines = new ArrayList(sizeof(PanelLine));
	PushFiller(lines, 20, "one", 150);
	PushFiller(lines, 21, "two", 104);
	ShowAll(lines, "", false, text, sizeof(text));
	AssertEq("254 bytes fit exactly", strlen(text), 254);
	AssertEq("nothing left out, no line", StrContains(text, "more"), -1);
	delete lines;
}

void Test_PanelTurn()
{
	PanelTurn turn;
	ArrayList seen = new ArrayList(sizeof(PanelSeen));
	AssertEq("starts on the first page", Turn(turn, seen, 1, 100.0), 0);
	AssertEq("stays for the interval", Turn(turn, seen, 1, 107.0), 0);
	AssertEq("then the next page", Turn(turn, seen, 1, 108.0), 1);
	AssertEq("stays again", Turn(turn, seen, 1, 115.0), 1);
	AssertEq("the last page", Turn(turn, seen, 1, 116.0), 2);
	AssertEq("and back to the first", Turn(turn, seen, 1, 124.0), 0);
	AssertEq("no change of page within two seconds", Turn(turn, seen, 2, 125.0), 0);
	AssertEq("progress brings its page up", Turn(turn, seen, 2, 126.0), 2);
	AssertEq("for a whole interval", Turn(turn, seen, 2, 133.0), 2);
	AssertEq("then the rotation goes on", Turn(turn, seen, 2, 134.0), 0);
	AssertEq("steady progress does not hold the panel", Turn(turn, seen, 3, 137.0), 0);
	AssertEq("the other pages get their turn", Turn(turn, seen, 4, 142.0), 1);
	delete seen;

	PanelTurn other;
	seen = new ArrayList(sizeof(PanelSeen));
	Turn(other, seen, 1, 10.0, 30);
	AssertEq("30 seconds: still the first page", Turn(other, seen, 1, 38.0, 30), 0);
	AssertEq("30 seconds: the next page", Turn(other, seen, 1, 40.0, 30), 1);
	delete seen;

	AssertEq("a time is no progress", Panel_ProgressOf("Job\n2h 10m\n2/16\n"), Panel_ProgressOf("Job\n2h 9m\n2/16\n"));
	AssertTrue("a count is", Panel_ProgressOf("Job\n2/16\n") != Panel_ProgressOf("Job\n3/16\n"));
	AssertTrue("a score is", Panel_ProgressOf("1,250 / 5,000 CP\n") != Panel_ProgressOf("1,350 / 5,000 CP\n"));
}

// Tests of the Auto mode of titan-hud's right side panel (#1419:
// titan-hud/auto.sp): what comes first, what is left out, and that it stays
// calm. Part of test-titan-hud.sp, which includes it.

/** `bytes` > 0: a text of that many bytes that starts with the key and ends in a blank line. */
static void PushAuto(ArrayList items, const char[] key, int tier, int order, int percent = 0, bool here = true, int bytes = 10, const char[] owner = "quests")
{
	AutoItem item;
	strcopy(item.key, sizeof(item.key), key);
	strcopy(item.owner, sizeof(item.owner), owner);
	strcopy(item.text, sizeof(item.text), key);
	while (strlen(item.text) < bytes - 3)
	{
		StrCat(item.text, sizeof(item.text), "x");
	}
	StrCat(item.text, sizeof(item.text), "\n \n");
	item.tier = tier;
	item.order = order;
	item.percent = percent;
	item.here = here;
	items.PushArray(item, sizeof(item));
}

/** Rank `items` and compare the blocks they give in order; `held` is then the last redraw. Returns the pages. */
static int AssertBlocks(const char[] label, ArrayList items, ArrayList held, bool resort, const char[] expected)
{
	char keys[256];
	ArrayList blocks = new ArrayList(sizeof(PanelBlock));
	Auto_Rank(items, held, resort);
	Auto_Blocks(items, false, held, blocks);
	PanelBlock block;
	for (int i = 0; i < blocks.Length; i++)
	{
		blocks.GetArray(i, block, sizeof(block));
		Format(keys, sizeof(keys), "%s%s ", keys, block.key);
	}
	AssertStrEq(label, keys, expected);
	ArrayList pages = new ArrayList(sizeof(PanelPage));
	Panel_Layout(blocks, false, pages);
	int count = pages.Length;
	delete pages;
	delete blocks;
	items.Clear();
	return count;
}

void Test_AutoFromLine()
{
	PanelLine line;
	AutoItem item;
	line.order = 21;
	strcopy(line.owner, sizeof(line.owner), "missions");
	strcopy(line.text, sizeof(line.text), "M\n");
	Auto_FromLine(line, item);
	AssertStrEq("key", item.key, "missions:21");
	AssertStrEq("owner", item.owner, "missions");
	AssertStrEq("text", item.text, "M\n");
	AssertEq("the Team Contract is live", item.tier, AUTO_TIER_LIVE);
	strcopy(line.owner, sizeof(line.owner), "contracts");
	Auto_FromLine(line, item);
	AssertEq("an older plugin's tracked contract is progress", item.tier, AUTO_TIER_PROGRESS);
	AssertEq("at its place in the tracked list", item.order, 1);
	AssertTrue("it can progress here", item.here);
}

void Test_AutoRank()
{
	ArrayList items = new ArrayList(sizeof(AutoItem));
	ArrayList held = new ArrayList(sizeof(AutoHeld));
	PushAuto(items, "low", AUTO_TIER_PROGRESS, -1, 40);
	PushAuto(items, "far", AUTO_TIER_PROGRESS, -1, 99, false);
	PushAuto(items, "high", AUTO_TIER_PROGRESS, -1, 90);
	PushAuto(items, "second", AUTO_TIER_PROGRESS, 1, 80);
	PushAuto(items, "farTracked", AUTO_TIER_PROGRESS, 2, 95, false);
	PushAuto(items, "first", AUTO_TIER_PROGRESS, 0, 5);
	PushAuto(items, "watching", AUTO_TIER_SPECTATORS, 0);
	PushAuto(items, "supply", AUTO_TIER_LIVE, 110);
	PushAuto(items, "team", AUTO_TIER_LIVE, 20, .owner = "missions");
	AssertBlocks("live, spectators, tracked, closest to complete", items, held, true, "team supply watching first second high low ");
	PushAuto(items, "far", AUTO_TIER_PROGRESS, -1, 99, false);
	PushAuto(items, "farTracked", AUTO_TIER_PROGRESS, 2, 95, false);
	AssertBlocks("nothing can progress here: only the tracked ones", items, held, true, "farTracked ");
	AssertEq("nothing relevant: an empty panel", AssertBlocks("nothing at all", items, held, true, ""), 0);
	delete items;
	delete held;
}

void Test_AutoCalm()
{
	ArrayList items = new ArrayList(sizeof(AutoItem));
	ArrayList held = new ArrayList(sizeof(AutoHeld));
	PushAuto(items, "a", AUTO_TIER_PROGRESS, -1, 50);
	PushAuto(items, "b", AUTO_TIER_PROGRESS, -1, 40);
	AssertBlocks("closest first", items, held, true, "a b ");
	PushAuto(items, "a", AUTO_TIER_PROGRESS, -1, 50);
	PushAuto(items, "b", AUTO_TIER_PROGRESS, -1, 60);
	PushAuto(items, "c", AUTO_TIER_PROGRESS, -1, 99);
	AssertBlocks("places are held between two sorts", items, held, false, "a b c ");
	PushAuto(items, "a", AUTO_TIER_PROGRESS, -1, 50);
	PushAuto(items, "b", AUTO_TIER_PROGRESS, -1, 60);
	PushAuto(items, "c", AUTO_TIER_PROGRESS, -1, 99);
	AssertBlocks("the next sort moves them", items, held, true, "c b a ");
	delete items;
	delete held;
}

/** Two picks of 100 bytes and a third of `bytes`, in the 254 bytes of a page. */
static int AssertThird(const char[] label, ArrayList items, ArrayList held, int bytes, const char[] expected)
{
	PushAuto(items, "a", AUTO_TIER_PROGRESS, -1, 90, true, 100);
	PushAuto(items, "b", AUTO_TIER_PROGRESS, -1, 80, true, 100);
	PushAuto(items, "c", AUTO_TIER_PROGRESS, -1, 70, true, bytes);
	return AssertBlocks(label, items, held, false, expected);
}

void Test_AutoBlocks()
{
	ArrayList items = new ArrayList(sizeof(AutoItem));
	ArrayList held = new ArrayList(sizeof(AutoHeld));
	AssertEq("picks never add a page", AssertThird("no room: left out whole", items, held, 100, "a b "), 1);
	AssertThird("fits, but without room to spare", items, held, 50, "a b ");
	AssertThird("fits with room to spare", items, held, 40, "a b c ");
	AssertEq("one page", AssertThird("once shown it stays while it fits", items, held, 50, "a b c "), 1);
	AssertThird("too long again", items, held, 60, "a b ");
	PushAuto(items, "a", AUTO_TIER_PROGRESS, -1, 90, true, 100);
	PushAuto(items, "long", AUTO_TIER_PROGRESS, -1, 80, true, 200);
	PushAuto(items, "short", AUTO_TIER_PROGRESS, -1, 70, true, 50);
	AssertBlocks("the next one gets the room", items, held, true, "a short ");
	delete items;
	delete held;
}

void Test_AutoPages()
{
	ArrayList items = new ArrayList(sizeof(AutoItem));
	ArrayList held = new ArrayList(sizeof(AutoHeld));
	PushAuto(items, "supply", AUTO_TIER_LIVE, 110, 0, true, 200);
	PushAuto(items, "a", AUTO_TIER_PROGRESS, -1, 90, true, 100);
	PushAuto(items, "b", AUTO_TIER_PROGRESS, -1, 80, true, 100);
	AssertEq("a page for each", AssertBlocks("a full page of live things: the best pick still shows", items, held, true, "supply a "), 2);
	PushAuto(items, "supply", AUTO_TIER_LIVE, 110, 0, true, 200);
	PushAuto(items, "one", AUTO_TIER_PROGRESS, 0, 10, true, 100);
	PushAuto(items, "two", AUTO_TIER_PROGRESS, 1, 10, true, 200);
	PushAuto(items, "a", AUTO_TIER_PROGRESS, -1, 90, true, 40);
	AssertEq("tracked items get their pages", AssertBlocks("no picks when the tracked ones need pages", items, held, true, "supply one two "), 3);
	delete items;
	delete held;
}

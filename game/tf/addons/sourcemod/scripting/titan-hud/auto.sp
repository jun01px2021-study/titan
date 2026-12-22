// titan-hud: the ranking of the side panel's Auto mode (#1419), with no game
// state. Included by titan-hud.sp after pages.sp, and by
// tests/test-titan-hud.sp. The order, most important first:
//   1. live: anything with a timer or a call to act (Team Contract, supply,
//      reanimators), in the panel's own line order;
//   2. the spectators, while someone watches;
//   3. progress: contracts, quests and challenges. The ones tracked by hand
//      come first, in the player's order, then the closest to complete. What
//      cannot progress here is left out while something else can.
// Automatic picks only fill the room the rest leaves on one page, so they never
// add pages; without a tracked item the best one always shows. What is left
// is drawn like any other panel: whole blocks, in pages (`panelMode`, pages.sp).
// The panel stays calm: automatic picks keep their place until the next
// re-sort (AUTO_SORT_EVERY).

#define AUTO_KEY_LEN 80
#define AUTO_SORT_EVERY 8.0      // seconds an automatic pick keeps its place
#define AUTO_NOT_HELD 999
#define AUTO_SPARE 12            // bytes to spare before a left out pick comes back

#define AUTO_TIER_LIVE 0
#define AUTO_TIER_SPECTATORS 1
#define AUTO_TIER_PROGRESS 2

// Block orders: tracked items as TITAN_TRACK_ORDER (include/titan/tracking.inc).
#define AUTO_TRACKED_FIRST 20
#define AUTO_TRACKED_LAST 29
#define AUTO_PICK_ORDER 90       // below 100: its progress brings its page up too

/** One block that may show in Auto mode. */
enum struct AutoItem
{
	char key[AUTO_KEY_LEN];      // "<owner>:<id>", first: ArrayList.FindString reads it
	char owner[PANEL_MAX_OWNER];
	int tier;
	int order;                   // live: the line's order; progress: place in the tracked list, -1 = automatic
	int percent;                 // progress: 0 to 100
	bool here;                   // can progress in this mode, map and class
	int held;                    // place at the last redraw, AUTO_NOT_HELD = free to move
	bool shown;                  // on the panel at the last redraw
	char text[PANEL_MAX_TEXT];
}

/** What the last redraw did with a block. */
enum struct AutoHeld
{
	char key[AUTO_KEY_LEN];
	bool shown;
}

/** A line set with TitanHud_SetPanelLine as an Auto block. */
void Auto_FromLine(PanelLine line, AutoItem item)
{
	FormatEx(item.key, AUTO_KEY_LEN, "%s:%d", line.owner, line.order);
	strcopy(item.owner, PANEL_MAX_OWNER, line.owner);
	strcopy(item.text, PANEL_MAX_TEXT, line.text);
	item.tier = AUTO_TIER_LIVE;
	item.order = line.order;
	item.here = true;
	// Contract and challenge plugins built before Auto send lines, not offers.
	if (line.order >= AUTO_TRACKED_FIRST && line.order <= AUTO_TRACKED_LAST
		&& (StrEqual(line.owner, "contracts") || StrEqual(line.owner, "challenges")))
	{
		item.tier = AUTO_TIER_PROGRESS;
		item.order = line.order - AUTO_TRACKED_FIRST;
	}
}

int Auto_Compare(int index1, int index2, Handle array, Handle hndl)
{
	ArrayList items = view_as<ArrayList>(array);
	AutoItem a, b;
	items.GetArray(index1, a, sizeof(a));
	items.GetArray(index2, b, sizeof(b));
	if (a.tier != b.tier)
	{
		return a.tier < b.tier ? -1 : 1;
	}
	if (a.tier == AUTO_TIER_PROGRESS)
	{
		bool tracked = a.order >= 0;
		if (tracked != (b.order >= 0))
		{
			return tracked ? -1 : 1;
		}
		if (!tracked && a.held != b.held)
		{
			return a.held < b.held ? -1 : 1;
		}
		if (!tracked && a.percent != b.percent)
		{
			return a.percent > b.percent ? -1 : 1;
		}
	}
	if (a.order != b.order)
	{
		return a.order < b.order ? -1 : 1;
	}
	return strcmp(a.key, b.key);
}

/**
 * Leave out what cannot progress here and put the rest in order. `held` is the
 * last redraw (Auto_Blocks fills it); `resort` lets the automatic picks move.
 */
void Auto_Rank(ArrayList items, ArrayList held, bool resort)
{
	AutoItem item;
	bool here = false;
	for (int i = 0; i < items.Length && !here; i++)
	{
		items.GetArray(i, item, sizeof(item));
		here = item.tier == AUTO_TIER_PROGRESS && item.here;
	}
	AutoHeld last;
	for (int i = items.Length - 1; i >= 0; i--)
	{
		items.GetArray(i, item, sizeof(item));
		if (item.tier == AUTO_TIER_PROGRESS && !item.here && (here || item.order < 0))
		{
			items.Erase(i);
			continue;
		}
		int place = held.FindString(item.key);
		item.held = resort || place == -1 ? AUTO_NOT_HELD : place;
		item.shown = false;
		if (place != -1)
		{
			held.GetArray(place, last, sizeof(last));
			item.shown = last.shown;
		}
		items.SetArray(i, item, sizeof(item));
	}
	items.SortCustom(Auto_Compare);
}

/**
 * The ranked items as blocks for the pages (pages.sp). An automatic pick that
 * does not fit on one page with everything above it is left out whole and the
 * next one gets its chance; the first is kept when nothing tracked shows.
 */
void Auto_Blocks(ArrayList items, bool stuck, ArrayList held, ArrayList blocks)
{
	held.Clear();
	bool team = false;
	bool progress = false;
	AutoItem item;
	AutoHeld next;
	for (int i = 0; i < items.Length; i++)
	{
		items.GetArray(i, item, sizeof(item));
		bool pick = item.tier == AUTO_TIER_PROGRESS && item.order < 0;
		int order = item.order;
		if (item.tier == AUTO_TIER_SPECTATORS)
		{
			order = ORDER_SPECTATORS;
		}
		else if (item.tier == AUTO_TIER_PROGRESS)
		{
			order = pick ? AUTO_PICK_ORDER : AUTO_TRACKED_FIRST + item.order;
		}
		int before = blocks.Length;
		Panel_AddLine(blocks, item.key, item.owner, order, item.text, team);
		strcopy(next.key, sizeof(next.key), item.key);
		// A countdown changes length: without room to spare a block at the
		// edge would come and go every few seconds.
		next.shown = !pick || !progress
			|| Panel_TotalSize(blocks, stuck) <= PANEL_ROOM - (item.shown ? 0 : AUTO_SPARE);
		if (!next.shown)
		{
			blocks.Resize(before);
		}
		held.PushArray(next, sizeof(next));
		progress = progress || item.tier == AUTO_TIER_PROGRESS;
	}
}

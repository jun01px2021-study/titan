// titan-hud: which page of the right side panel a player sees now (#1413): the
// rotation, and progress on a tracked block that brings its page up. Pure logic
// with no game state. Included after pages.sp by titan-hud.sp and by
// tests/test-titan-hud.sp.

#define PANEL_MIN_SHOWN   2.0     // seconds a page stays before progress may replace it

/** Where one player's rotation is. */
enum struct PanelTurn
{
	char anchor[PANEL_MAX_KEY]; // first block of the page shown: keeps the page when others change
	int page;
	float since;
}

/** The progress of a tracked block when it was last read. */
enum struct PanelSeen
{
	char key[PANEL_MAX_KEY];
	int progress;
	bool pending;             // it changed and its page was not shown since
	float jumpedAt;
}

/**
 * The numbers left of each "/" ("2/16", "1,250 / 5,000 CP") as one value.
 * Times, dates and percentages also change without progress: not read.
 */
int Panel_ProgressOf(const char[] text)
{
	int hash = 17;
	for (int i = 1; text[i] != '\0'; i++)
	{
		if (text[i] != '/')
		{
			continue;
		}
		hash = hash * 31 + 7;
		int at = text[i - 1] == ' ' ? i - 2 : i - 1;
		for (; at >= 0 && (Panel_IsDigit(text[at]) || text[at] == ',' || text[at] == '.'); at--)
		{
			hash = hash * 31 + text[at];
		}
	}
	return hash;
}

static bool Panel_OnPage(PanelPage page, PanelBlock block, int index)
{
	return index >= page.first && index <= page.last || block.team && page.team;
}

static int Panel_PageOf(ArrayList pages, ArrayList blocks, int index)
{
	if (index == -1)
	{
		return -1;
	}
	PanelBlock block;
	blocks.GetArray(index, block, sizeof(block));
	PanelPage page;
	for (int i = 0; i < pages.Length; i++)
	{
		pages.GetArray(i, page, sizeof(page));
		if (Panel_OnPage(page, block, index))
		{
			return i;
		}
	}
	return -1;
}

/** Read the progress of the tracked blocks into `seen`; new blocks start without a change. */
static void Panel_ReadProgress(ArrayList blocks, ArrayList seen)
{
	PanelSeen entry;
	for (int i = seen.Length - 1; i >= 0; i--)
	{
		seen.GetArray(i, entry, sizeof(entry));
		if (Panel_BlockIndex(blocks, entry.key) == -1)
		{
			seen.Erase(i);
		}
	}
	PanelBlock block;
	for (int i = 0; i < blocks.Length; i++)
	{
		blocks.GetArray(i, block, sizeof(block));
		// Tracked items only (TITAN_TRACK_ORDER, and the race at 11).
		if (block.team || block.order <= 10 || block.order >= 100)
		{
			continue;
		}
		int progress = Panel_ProgressOf(block.text);
		int at = seen.FindString(block.key);
		if (at == -1)
		{
			strcopy(entry.key, sizeof(entry.key), block.key);
			entry.progress = progress;
			entry.pending = false;
			entry.jumpedAt = -1.0;
			seen.PushArray(entry, sizeof(entry));
			continue;
		}
		seen.GetArray(at, entry, sizeof(entry));
		if (entry.progress != progress)
		{
			entry.progress = progress;
			entry.pending = true;
			seen.SetArray(at, entry, sizeof(entry));
		}
	}
}

/**
 * The page to show now. The next one comes after `interval` seconds. A tracked
 * block that made progress brings its page up first, at most once per round of
 * all pages, so a block that changes all the time cannot hold the panel.
 * `seen` holds PanelSeen entries of this player.
 */
int Panel_Turn(ArrayList blocks, ArrayList pages, PanelTurn turn, ArrayList seen, float now, int interval)
{
	int count = pages.Length;
	if (turn.anchor[0] == '\0')
	{
		turn.since = now;
	}
	int page = Panel_PageOf(pages, blocks, Panel_BlockIndex(blocks, turn.anchor));
	if (page == -1)
	{
		page = turn.page < count ? turn.page : count - 1;
	}

	Panel_ReadProgress(blocks, seen);
	PanelSeen entry;
	int jump = -1;
	float shown = now - turn.since;
	for (int i = 0; i < seen.Length && jump == -1 && shown >= PANEL_MIN_SHOWN; i++)
	{
		seen.GetArray(i, entry, sizeof(entry));
		if (!entry.pending || (entry.jumpedAt >= 0.0 && now - entry.jumpedAt < float(interval * count)))
		{
			continue;
		}
		int wanted = Panel_PageOf(pages, blocks, Panel_BlockIndex(blocks, entry.key));
		if (wanted != -1 && wanted != page)
		{
			jump = wanted;
			entry.jumpedAt = now;
			seen.SetArray(i, entry, sizeof(entry));
		}
	}
	if (jump != -1)
	{
		page = jump;
		turn.since = now;
	}
	else if (shown >= float(interval) - 0.5) // the panel is drawn once a second
	{
		page = (page + 1) % count;
		turn.since = now;
	}

	PanelPage current;
	pages.GetArray(page, current, sizeof(current));
	PanelBlock block;
	turn.page = page;
	turn.anchor[0] = '\0';
	for (int i = 0; i < blocks.Length; i++)
	{
		blocks.GetArray(i, block, sizeof(block));
		if (!Panel_OnPage(current, block, i))
		{
			continue;
		}
		// The head is on every page: it says nothing about which one this is.
		if (turn.anchor[0] == '\0' && !(block.team && current.team))
		{
			strcopy(turn.anchor, sizeof(turn.anchor), block.key);
		}
		int at = seen.FindString(block.key);
		if (at != -1)
		{
			seen.GetArray(at, entry, sizeof(entry));
			entry.pending = false;
			seen.SetArray(at, entry, sizeof(entry));
		}
	}
	return page;
}

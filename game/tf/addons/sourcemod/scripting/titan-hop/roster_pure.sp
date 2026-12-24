// titan-hop: the rules of the player names on the "Join this server?" screen (roster.sp, #1978), without
// game calls: one player's line, which lines fit on a page, and when a late answer may still draw.
// Tests: tests/test-titan-hop.sp.

/** Characters of a player name on the screen. */
#define ROSTER_NAME_CHARS 18
/** Bytes of one line: a name of 18 wide characters, the level and the away mark. */
#define ROSTER_LINE_LEN 112
/** Lines on the first page (it also shows the map, players and region) and on the later ones. */
#define ROSTER_FIRST_LINES 6
#define ROSTER_NEXT_LINES 10

/** "Name · Level 45", plus " (away)" for an AFK player. Cuts `name`. */
void Roster_LineText(char[] name, int maxname, int level, bool away, char[] out, int maxlen)
{
	Titan_Truncate(name, maxname, ROSTER_NAME_CHARS);
	if (name[0] == '\0')
	{
		strcopy(name, maxname, "Unnamed");
	}
	FormatEx(out, maxlen, "%s · Level %d%s", name, level, away ? " (away)" : "");
}

/**
 * The line under the names, "" for none: nobody plays, or the website lists fewer people than play
 * there (it only knows players with a Titan account).
 */
void Roster_RestText(int players, int named, char[] out, int maxlen)
{
	out[0] = '\0';
	if (players <= 0 && named <= 0)
	{
		strcopy(out, maxlen, "Nobody is playing right now.");
	}
	else if (named > 0 && players > named)
	{
		FormatEx(out, maxlen, "and %d more", players - named);
	}
}

/**
 * The lines of page `page` (0 = the first): from `start` up to, not including, `end`. A page takes as many
 * lines as fit in its bytes (each line costs one more for its line end) and at least one. False when there
 * is no such page.
 */
bool Roster_Page(const int[] bytes, int count, int page, int firstBytes, int nextBytes, int &start, int &end)
{
	start = 0;
	end = 0;
	for (int i = 0; i <= page; i++)
	{
		start = end;
		if (start >= count)
		{
			return false;
		}
		int left = i == 0 ? firstBytes : nextBytes;
		int most = i == 0 ? ROSTER_FIRST_LINES : ROSTER_NEXT_LINES;
		while (end < count && end - start < most && (end == start || left > bytes[end]))
		{
			left -= bytes[end] + 1;
			end++;
		}
	}
	return true;
}

/** Pages the lines need (at least one, also without lines). */
int Roster_Pages(const int[] bytes, int count, int firstBytes, int nextBytes)
{
	int pages = 1, start, end;
	while (Roster_Page(bytes, count, pages, firstBytes, nextBytes, start, end))
	{
		pages++;
	}
	return pages;
}

/** An answer draws only on the screen it was asked for, while that is still the menu in front of the player. */
bool Roster_MayDraw(bool open, bool inFront, const char[] shownId, const char[] answerId)
{
	return open && inFront && answerId[0] != '\0' && StrEqual(shownId, answerId);
}

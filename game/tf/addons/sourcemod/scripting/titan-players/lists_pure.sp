// titan-players: what the lists of this plugin share (#1915): the rows that fit
// the text a player types after a command, a row whose name is cut so the rest
// of it stays on screen, and the page a list opens on. No game state in here:
// tests/players-lists.sp runs it.

#include <titan/menu>
#include <titan/search>

/** Bytes of one name in a searched list ("Label|other name|..."). */
#define LISTS_NAME_LEN 256
/** Characters a name keeps, however long the rest of its row is. */
#define LISTS_NAME_MIN 6
/** Items on one page of a menu with more than one page. */
#define LISTS_MENU_ROWS 7

/** The rows of `names` that fit `typed`, best first, as indexes in `hits`. Returns how many. */
int Lists_Find(ArrayList names, const char[] typed, ArrayList hits)
{
	char text[TITAN_SEARCH_LEN], name[LISTS_NAME_LEN];
	strcopy(text, sizeof(text), typed);
	hits.Clear();
	do
	{
		int words = 0; // hits at the start of a word stand first
		for (int i = 0; i < names.Length; i++)
		{
			names.GetString(i, name, sizeof(name));
			int fit = TitanSearch_Fit(name, text);
			if (fit == TitanFit_None)
			{
				continue;
			}
			int at = hits.Push(i);
			if (fit == TitanFit_Word)
			{
				for (; at > words; at--)
				{
					hits.SwapAt(at, at - 1);
				}
				words++;
			}
		}
	}
	while (hits.Length == 0 && TitanSearch_Singular(text));
	return hits.Length;
}

/** The first item to show of a list of `count` items that was left at `first`: it may be shorter now. */
int Lists_First(int first, int count)
{
	if (first < count)
	{
		return first < 0 ? 0 : first;
	}
	return count > 0 ? (count - 1) / LISTS_MENU_ROWS * LISTS_MENU_ROWS : 0;
}

static int Lists_Chars(const char[] text)
{
	int chars = 0;
	for (int i = 0; text[i] != '\0'; i++)
	{
		if ((text[i] & 0xC0) != 0x80)
		{
			chars++;
		}
	}
	return chars;
}

/** `before` + `name` + `after` in one row: only the name is cut to make it fit. */
void Lists_Row(char[] out, int maxlen, const char[] before, const char[] name, const char[] after)
{
	char fit[TITAN_MENU_WIDTH * 4 + 4];
	int width = TITAN_MENU_WIDTH - Lists_Chars(before) - Lists_Chars(after);
	TitanMenu_Fit(fit, sizeof(fit), name, width < LISTS_NAME_MIN ? LISTS_NAME_MIN : width);
	FormatEx(out, maxlen, "%s%s%s", before, fit, after);
}

/** "100" -> the page (from 0) with place 100 on it, at most `last`; -1 when `typed` is no place. */
int Lists_PageOf(const char[] typed, int rows, int last)
{
	int start = typed[0] == '#' ? 1 : 0;
	int place;
	if (typed[start] == '\0' || StringToIntEx(typed[start], place) != strlen(typed[start]) || place < 1)
	{
		return -1;
	}
	int page = (place - 1) / rows;
	return page > last ? last : page;
}

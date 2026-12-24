// One text helper for menus, KeyHintText, HudHintText and HUD text (#1679): the
// caller marks the parts of a text that may be shortened, and a text over its
// byte limit loses the least useful parts first:
//   1. FIT_NAME    long names (contract, item, map, player), ended with "..."
//   2. FIT_DETAIL  descriptions, ended with "..."
//   3. FIT_FILLER  filler words, removed whole, the last one first
//   4. what is left of the descriptions, then of the names
// Everything else (numbers, progress, timers, keys to press, warnings) is never
// shortened. A text under its limit does not change.
//
// The pieces take one %s each and go into the format string or the phrase
// argument, so the text is measured after translation and with its numbers:
//   FormatEx(text, sizeof(text), FIT_NAME ... " %d/%d" ... FIT_FILLER, name, a, b, " so far");
//   Titan_FitText(text, sizeof(text), TITAN_LIMIT_KEYHINT, "contract hint");
// or, for a menu, right before Display:
//   Titan_FitMenu(menu, "store cart");
// A marked text must always go through one of the two: they take the marks out.
//
// Lengths are bytes, not letters. A cut never splits a character or a colour
// code. Put marks inside colour codes, not around them. Each text that had to
// be shortened is logged once per plugin load under its key, so a text that is
// always too long can be written shorter.
#if defined _titan_common_fit_included
 #endinput
#endif
#define _titan_common_fit_included

#include <titan/common/wrap>

#define FIT_NAME   "\x10%s\x13"
#define FIT_DETAIL "\x11%s\x13"
#define FIT_FILLER "\x12%s\x13"

#define TITAN_FIT_MARK_NAME   0x10
#define TITAN_FIT_MARK_DETAIL 0x11
#define TITAN_FIT_MARK_FILLER 0x12
#define TITAN_FIT_MARK_END    0x13

// Longest texts, without the ending NUL.
/** A menu or panel page with its title: display_pkt[512] of SourceMod's radio
 *  menus (core/MenuStyle_Radio.h), and MAX_MENU_STRING 512 in the TF2 client. */
#define TITAN_LIMIT_MENU    TITAN_PANEL_BYTES
/** KeyHintText: a user message holds 255 bytes (MAX_USER_MSG_DATA in the SDK's
 *  public/const.h), minus the byte with the number of texts and the NUL. */
#define TITAN_LIMIT_KEYHINT 253
/** HintText, what PrintHintText sends: the message holds more, but the TF2 client
 *  copies the text into wchar_t szBuf[128] before it draws it
 *  (CHudHintDisplay::LocalizeAndDisplay, game/client/hud_hintdisplay.cpp), so 127
 *  characters show. The two others have more room there than the message has:
 *  wszBuf[256] for a key hint, 512 bytes for HUD text (game/client/message.cpp). */
#define TITAN_LIMIT_HINT    127
/** ShowHudText and ShowSyncHudText: buffer[255-36] in SourceMod's smn_hudtext.cpp. */
#define TITAN_LIMIT_HUD     218

/** Marked parts in one text or menu page; more than this are never shortened. */
#define TITAN_FIT_PARTS 48

/** Shortest name or description of the first round, and of the last one. */
#define TITAN_FIT_SHORT 15
#define TITAN_FIT_LAST  8

/** Between the title and the items of a page while a menu is measured. */
#define TITAN_FIT_ROW 0x1F

/** Longest title or item of a menu, with its marks. */
#define TITAN_FIT_ROW_LEN 1024

enum struct TitanFitPart
{
	int start; // first byte after the mark
	int len;   // bytes of the part
	int mark;  // TITAN_FIT_MARK_*
	int kept;  // bytes still shown, without the "..."
}

/** Bytes of a part at `cap` bytes with its "..."; 0 when not one character fits. */
stock int Titan_FitKept(const char[] text, int start, int len, int cap)
{
	if (len <= cap)
	{
		return len;
	}
	int kept = 0;
	while (kept < len)
	{
		int step = Titan_WrapUnitBytes(text, start + kept);
		if (kept + step > len || kept + step > cap - 3)
		{
			break;
		}
		kept += step;
	}
	while (kept > 0 && text[start + kept - 1] == ' ')
	{
		kept--;
	}
	return kept;
}

/** Bytes a part takes on screen when `kept` of its `len` bytes stay. */
stock int Titan_FitShown(int kept, int len)
{
	return kept == len || kept == 0 ? kept : kept + 3;
}

/**
 * Shorten the parts with `mark`, the longest first, to no less than `least`
 * bytes each, until the text of `size` bytes fits `limit`. Returns its new size.
 */
stock int Titan_FitShorten(const char[] text, TitanFitPart[] parts, int count, int mark, int least, int size, int limit)
{
	if (size <= limit)
	{
		return size;
	}
	int rest = size;
	int longest = least;
	for (int i = 0; i < count; i++)
	{
		if (parts[i].mark != mark)
		{
			continue;
		}
		rest -= Titan_FitShown(parts[i].kept, parts[i].len);
		if (parts[i].len > longest)
		{
			longest = parts[i].len;
		}
	}
	// The longest cap at which the text fits; `least` when none does.
	int low = least;
	int high = longest;
	while (low < high)
	{
		int cap = (low + high + 1) / 2;
		int total = rest;
		for (int i = 0; i < count; i++)
		{
			if (parts[i].mark == mark)
			{
				total += Titan_FitShown(Titan_FitKept(text, parts[i].start, parts[i].len, cap), parts[i].len);
			}
		}
		if (total <= limit)
		{
			low = cap;
		}
		else
		{
			high = cap - 1;
		}
	}
	for (int i = 0; i < count; i++)
	{
		if (parts[i].mark == mark)
		{
			parts[i].kept = Titan_FitKept(text, parts[i].start, parts[i].len, low);
			rest += Titan_FitShown(parts[i].kept, parts[i].len);
		}
	}
	return rest;
}

/** Remove whole parts with `mark`, the last one first, until the text fits. */
stock int Titan_FitDrop(TitanFitPart[] parts, int count, int mark, int size, int limit)
{
	for (int i = count - 1; i >= 0 && size > limit; i--)
	{
		if (parts[i].mark == mark)
		{
			size -= Titan_FitShown(parts[i].kept, parts[i].len);
			parts[i].kept = 0;
		}
	}
	return size;
}

/**
 * Shorten the marked parts of `text` in place until it fits `limit` bytes, and
 * take all marks out. Returns the bytes of the new text: more than `limit` when
 * the parts that are never shortened are too long by themselves.
 */
stock int Titan_FitMarked(char[] text, int limit, const char[] key)
{
	TitanFitPart parts[TITAN_FIT_PARTS];
	int count = 0;
	int size = 0;
	bool open = false;
	for (int i = 0; text[i] != '\0'; i++)
	{
		int c = text[i];
		if (c < TITAN_FIT_MARK_NAME || c > TITAN_FIT_MARK_END)
		{
			size++;
			continue;
		}
		if (open)
		{
			parts[count - 1].len = i - parts[count - 1].start;
			parts[count - 1].kept = parts[count - 1].len;
			open = false;
		}
		if (c != TITAN_FIT_MARK_END && count < TITAN_FIT_PARTS)
		{
			parts[count].start = i + 1;
			parts[count].mark = c;
			count++;
			open = true;
		}
	}
	if (open)
	{
		// The buffer was too small for the end of the text.
		int len = strlen(text) - parts[count - 1].start;
		parts[count - 1].len = len;
		parts[count - 1].kept = len;
	}

	int before = size;
	size = Titan_FitShorten(text, parts, count, TITAN_FIT_MARK_NAME, TITAN_FIT_SHORT, size, limit);
	size = Titan_FitShorten(text, parts, count, TITAN_FIT_MARK_DETAIL, TITAN_FIT_SHORT, size, limit);
	size = Titan_FitDrop(parts, count, TITAN_FIT_MARK_FILLER, size, limit);
	size = Titan_FitDrop(parts, count, TITAN_FIT_MARK_DETAIL, size, limit);
	size = Titan_FitShorten(text, parts, count, TITAN_FIT_MARK_NAME, TITAN_FIT_LAST, size, limit);
	if (before > limit)
	{
		Titan_FitLog(key, before, size, limit);
	}

	// Never longer than what was read, so it is written over the same buffer.
	int w = 0;
	int next = 0;
	int i = 0;
	while (text[i] != '\0')
	{
		int c = text[i];
		if (next < count && i == parts[next].start - 1)
		{
			TitanFitPart part;
			part = parts[next++];
			for (int k = 0; k < part.kept; k++)
			{
				text[w++] = text[part.start + k];
			}
			i = part.start + part.len;
			if (part.kept > 0 && part.kept < part.len)
			{
				text[w++] = '.';
				text[w++] = '.';
				text[w++] = '.';
			}
			else if (part.kept == 0 && part.len > 0 && (w == 0 || text[w - 1] == '\n'))
			{
				// The removed part was the whole line: no empty line stays behind.
				if (text[i] == TITAN_FIT_MARK_END)
				{
					i++;
				}
				if (text[i] == '\n')
				{
					i++;
				}
			}
			continue;
		}
		if (c < TITAN_FIT_MARK_NAME || c > TITAN_FIT_MARK_END)
		{
			text[w++] = text[i];
		}
		i++;
	}
	text[w] = '\0';
	return w;
}

/** Log once per key that a text was too long. */
stock void Titan_FitLog(const char[] key, int before, int after, int limit)
{
	static StringMap logged;
	if (logged == null)
	{
		logged = new StringMap();
	}
	if (logged.SetValue(key, before, false))
	{
		LogMessage("Text \"%s\" had %d bytes, the limit is %d: shortened to %d", key, before, limit, after);
	}
}

/**
 * Fit a marked text into `limit` bytes (TITAN_LIMIT_*) and take the marks out.
 * `key` names the text in the log. Returns false when the parts that are never
 * shortened are too long by themselves: the text is then cut at its end, at a
 * whole character.
 */
stock bool Titan_FitText(char[] text, int maxlen, int limit, const char[] key)
{
	if (limit > maxlen - 1)
	{
		limit = maxlen - 1;
	}
	if (Titan_FitMarked(text, limit, key) <= limit)
	{
		return true;
	}
	int end = 0;
	while (text[end] != '\0')
	{
		int step = Titan_WrapUnitBytes(text, end);
		if (end + step > limit)
		{
			break;
		}
		end += step;
	}
	text[end] = '\0';
	return false;
}

/**
 * PrintHintText for a text with names or numbers of any length: FIT_* marks in
 * `format` say what may be shorter. `key` names the text in the log.
 */
stock void Titan_FitHint(int client, const char[] key, const char[] format, any ...)
{
	char text[1024];
	SetGlobalTransTarget(client);
	VFormat(text, sizeof(text), format, 4);
	Titan_FitText(text, sizeof(text), TITAN_LIMIT_HINT, key);
	PrintHintText(client, "%s", text);
}

/** Bytes of the keys under the items: a blank row, "8. Previous", "9. Next", "0. Exit". */
stock int Titan_FitMenuKeys(Menu menu, bool paged)
{
	int bytes = 2;
	if (menu.ExitButton)
	{
		bytes += 12;
	}
	if (paged || menu.ExitBackButton)
	{
		bytes += 16;
	}
	if (paged)
	{
		bytes += 12;
	}
	return bytes;
}

/**
 * Fit every page of a menu (title, items and keys) into TITAN_LIMIT_MENU and
 * take the marks out of its title and items. Call it right before Display.
 * Returns false when a page is too long even with its marked parts shortened.
 */
stock bool Titan_FitMenu(Menu menu, const char[] key)
{
	static char row[TITAN_FIT_ROW_LEN];
	static char info[256];
	int style;
	int count = menu.ItemCount;
	int perPage = menu.Pagination;
	if (perPage <= 0 || perPage > count)
	{
		perPage = count;
	}
	int limit = TITAN_LIMIT_MENU - Titan_FitMenuKeys(menu, perPage < count);
	// SourceMod cannot change the text of an item: the items are taken out and added again.
	ArrayList rows = new ArrayList(ByteCountToCells(sizeof(row)));
	bool marked = false;
	bool fits = true;
	int first = 0;
	do
	{
		int last = first + perPage < count ? first + perPage : count;
		if (!Titan_FitMenuPage(menu, first, last, limit, key, rows, marked))
		{
			fits = false;
		}
		first = last;
	}
	while (first < count);
	if (marked)
	{
		ArrayList infos = new ArrayList(ByteCountToCells(sizeof(info)));
		ArrayList styles = new ArrayList();
		for (int i = 0; i < count; i++)
		{
			menu.GetItem(i, info, sizeof(info), style);
			infos.PushString(info);
			styles.Push(style);
		}
		menu.RemoveAllItems();
		for (int i = 0; i < count; i++)
		{
			infos.GetString(i, info, sizeof(info));
			rows.GetString(i, row, sizeof(row));
			menu.AddItem(info, row, styles.Get(i));
		}
		delete infos;
		delete styles;
	}
	delete rows;
	return fits;
}

/**
 * Fit the title and the items `first` up to `last` (exclusive) of a menu: the
 * new title is set, the new item texts are added to `rows`. `marked` turns true
 * when an item had marks.
 */
stock bool Titan_FitMenuPage(Menu menu, int first, int last, int limit, const char[] key, ArrayList rows, bool &marked)
{
	static char page[4096];
	static char row[TITAN_FIT_ROW_LEN];
	char info[2];
	int style;
	menu.GetTitle(page, TITAN_FIT_ROW_LEN);
	int w = strlen(page);
	bool title = StrContains(page, "\x13") != -1;
	for (int i = first; i < last; i++)
	{
		menu.GetItem(i, info, sizeof(info), style, row, sizeof(row));
		if (StrContains(row, "\x13") != -1)
		{
			marked = true;
		}
		page[w++] = TITAN_FIT_ROW;
		w += strcopy(page[w], sizeof(page) - w - (last - i), row);
		// "->1. " before the text; its line break counts as TITAN_FIT_ROW.
		limit -= 5;
	}
	page[w] = '\0';
	// One more byte: the line break after the title.
	int size = Titan_FitMarked(page, limit - 1, key);

	int from = 0;
	for (int i = first - 1; i < last; i++)
	{
		int end = from;
		while (page[end] != '\0' && page[end] != TITAN_FIT_ROW)
		{
			end++;
		}
		bool more = page[end] != '\0';
		page[end] = '\0';
		if (i >= first)
		{
			rows.PushString(page[from]);
		}
		else if (title)
		{
			menu.SetTitle("%s", page[from]);
		}
		from = more ? end + 1 : end;
	}
	return size <= limit - 1;
}

// Word wrap for item names and descriptions in menus, panels and HUD text
// (titantf/titan#1104). TF2 menus never wrap: a long line runs off the screen,
// so the item data used to carry hand-placed "\n" breaks. Titan_WrapText wraps
// any text at a visible width instead:
// - lines break between words; a word longer than a line is split at a whole
//   UTF-8 character, never inside one;
// - colour codes are not counted as width and never split: chat codes
//   "\x01".."\x06", "\x07RRGGBB" and "\x08RRGGBBAA", item colours "#RRGGBB"
//   (Titan_RemoveHexColors) and "{tag}" tags (TitanAPI_SanitizeRemoteText);
// - a "\n" in the text stays a line break (a real paragraph break), and an
//   empty line is kept as " " (the menu drops empty lines). The API sends a
//   description's line breaks as real "\n" (JSON `\n`, decoded once by
//   ripext), never as the two characters "\" "n" (#1257); a chat line folds
//   them into spaces with Titan_OneLine.
// A whole menu or panel is at most TITAN_PANEL_BYTES bytes (SourceMod's radio
// menu buffer); Titan_TextPage cuts a wrapped text that is longer into pages.
#if defined _titan_common_wrap_included
 #endinput
#endif
#define _titan_common_wrap_included

/** Visible characters per line: fits menus and panels at 1080p and lower. */
#define TITAN_WRAP_WIDTH 42

/** Bytes one menu or panel can show (SourceMod radio menu buffer minus its NUL). */
#define TITAN_PANEL_BYTES 511

stock bool Titan_WrapIsHex(int c)
{
	return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}

/** Bytes of the colour code or tag that starts at `text[i]` (0 when it is text). */
stock int Titan_WrapCodeBytes(const char[] text, int i)
{
	int c = text[i] & 0xFF;
	// 0x10..0x13: the marks of titan/common/fit.
	if ((c >= 0x01 && c <= 0x06) || (c >= 0x10 && c <= 0x13))
	{
		return 1;
	}
	if (c == 0x07 || c == 0x08)
	{
		int n = c == 0x07 ? 7 : 9;
		for (int k = 1; k < n; k++)
		{
			if (!Titan_WrapIsHex(text[i + k]))
			{
				return k;
			}
		}
		return n;
	}
	if (c == '#')
	{
		for (int k = 1; k <= 6; k++)
		{
			if (!Titan_WrapIsHex(text[i + k]))
			{
				return 0;
			}
		}
		return 7;
	}
	if (c == '{')
	{
		for (int k = 1; k <= 32; k++)
		{
			int d = text[i + k];
			if (d == '}')
			{
				return k + 1;
			}
			if (d == '\0' || d == '{' || d == ' ' || d == '\n')
			{
				return 0;
			}
		}
	}
	return 0;
}

/** Bytes of the UTF-8 character that starts at `text[i]` (1 for a stray byte). */
stock int Titan_WrapCharBytes(const char[] text, int i)
{
	int c = text[i] & 0xFF;
	int n = 1;
	if (c >= 0xF0)
	{
		n = 4;
	}
	else if (c >= 0xE0)
	{
		n = 3;
	}
	else if (c >= 0xC0)
	{
		n = 2;
	}
	for (int k = 1; k < n; k++)
	{
		if ((text[i + k] & 0xC0) != 0x80)
		{
			return k;
		}
	}
	return n;
}

/** Bytes of the code or character that starts at `text[i]`. */
stock int Titan_WrapUnitBytes(const char[] text, int i)
{
	int code = Titan_WrapCodeBytes(text, i);
	return code > 0 ? code : Titan_WrapCharBytes(text, i);
}

/**
 * End (exclusive) of the longest run of `text` from `pos` that fits in `bytes`
 * bytes: before its last line break when it has one, else before its last
 * space, else after its last whole character or code. The end of the text when
 * all of it fits; `pos` when not even one character fits.
 */
stock int Titan_WrapFit(const char[] text, int pos, int bytes)
{
	int limit = pos + bytes;
	int fit = pos;
	int lastBreak = -1;
	int lastSpace = -1;
	int i = pos;
	while (text[i] != '\0')
	{
		int step = Titan_WrapUnitBytes(text, i);
		if (i + step > limit)
		{
			break;
		}
		if (text[i] == '\n')
		{
			lastBreak = i;
		}
		else if (text[i] == ' ')
		{
			lastSpace = i;
		}
		i += step;
		fit = i;
	}
	if (text[i] == '\0')
	{
		return i;
	}
	if (lastBreak > pos)
	{
		return lastBreak;
	}
	if (lastSpace > pos)
	{
		return lastSpace;
	}
	return fit;
}

/**
 * Wraps `text` into `out` at `width` visible characters per line (see the top
 * of this file). `text` and `out` may be the same buffer. When the wrapped text
 * does not fit `maxlen`, it is cut after a whole word and ends with "...", and
 * false is returned.
 */
stock bool Titan_WrapText(const char[] text, char[] out, int maxlen, int width = TITAN_WRAP_WIDTH)
{
	if (maxlen < 1)
	{
		return false;
	}
	if (width < 1)
	{
		width = 1;
	}
	int len = strlen(text);
	// Each byte of `text` adds at most one byte ("\n" before it, " " before an empty line).
	char[] tmp = new char[len * 2 + 4];
	int w = 0;
	int col = 0;      // visible characters on the current line
	int spaces = 0;   // spaces read before the next word, not written yet
	bool content = false; // the current line shows a character
	int i = 0;
	while (i < len)
	{
		int c = text[i];
		if (c == '\r')
		{
			i++;
			continue;
		}
		if (c == '\n')
		{
			if (!content)
			{
				tmp[w++] = ' ';
			}
			tmp[w++] = '\n';
			col = 0;
			spaces = 0;
			content = false;
			i++;
			continue;
		}
		if (c == ' ' || c == '\t')
		{
			spaces++;
			i++;
			continue;
		}
		// One word: up to the next space or line break.
		int end = i;
		int wordWidth = 0;
		while (end < len)
		{
			int d = text[end];
			if (d == ' ' || d == '\t' || d == '\n' || d == '\r')
			{
				break;
			}
			int code = Titan_WrapCodeBytes(text, end);
			if (code > 0)
			{
				end += code;
				continue;
			}
			end += Titan_WrapCharBytes(text, end);
			wordWidth++;
		}
		if (col > 0 && col + spaces + wordWidth > width)
		{
			tmp[w++] = '\n';
			col = 0;
			content = false;
		}
		else
		{
			for (int s = 0; s < spaces; s++)
			{
				tmp[w++] = ' ';
			}
			col += spaces;
		}
		spaces = 0;
		// A word longer than a line is split at a whole character.
		int j = i;
		while (j < end)
		{
			int code = Titan_WrapCodeBytes(text, j);
			int n = code > 0 ? code : Titan_WrapCharBytes(text, j);
			if (code == 0)
			{
				if (col >= width)
				{
					tmp[w++] = '\n';
					col = 0;
				}
				col++;
				content = true;
			}
			for (int k = 0; k < n; k++)
			{
				tmp[w++] = text[j + k];
			}
			j += n;
		}
		i = end;
	}
	while (w > 0 && (tmp[w - 1] == ' ' || tmp[w - 1] == '\n'))
	{
		w--;
	}
	tmp[w] = '\0';
	if (w < maxlen)
	{
		strcopy(out, maxlen, tmp);
		return true;
	}
	// Too long: cut after a whole word and end with "...".
	int cut = maxlen > 4 ? Titan_WrapFit(tmp, 0, maxlen - 4) : 0;
	while (cut > 0 && (tmp[cut - 1] == ' ' || tmp[cut - 1] == '\n'))
	{
		cut--;
	}
	tmp[cut] = '\0';
	strcopy(out, maxlen, tmp);
	StrCat(out, maxlen, "...");
	return false;
}

/**
 * `text` as one chat line (#1257): every line break, tab and run of spaces
 * becomes one space, and the ends are trimmed. Chat shows no line breaks, so
 * a multi-line description reads "Line one Line two" there.
 */
stock void Titan_OneLine(char[] text)
{
	int w = 0;
	bool space = false;
	for (int i = 0; text[i] != '\0'; i++)
	{
		int c = text[i];
		if (c == '\n' || c == '\r' || c == '\t' || c == ' ')
		{
			space = w > 0;
			continue;
		}
		if (space)
		{
			text[w++] = ' ';
			space = false;
		}
		text[w++] = text[i];
	}
	text[w] = '\0';
}

/**
 * Page `page` (from 0) of a wrapped `text` when one page holds at most `bytes`
 * bytes: a page ends at a line break, so no line is cut. Writes the page into
 * `out` and returns the number of pages (0 for an empty text). `page` past the
 * last page is set back to 0 (paging round).
 */
stock int Titan_TextPage(const char[] text, int bytes, int &page, char[] out, int maxlen)
{
	out[0] = '\0';
	if (bytes < 1)
	{
		bytes = 1;
	}
	if (page < 0)
	{
		page = 0;
	}
	int len = strlen(text);
	int count = 0;
	int pos = 0;
	int start = -1;
	int stop = 0;
	int firstStart = 0;
	int firstStop = 0;
	while (pos < len)
	{
		// A page starts at its first character (no blank line on top).
		while (pos < len && (text[pos] == '\n' || text[pos] == ' '))
		{
			pos++;
		}
		if (pos >= len)
		{
			break;
		}
		int end = Titan_WrapFit(text, pos, bytes);
		if (end <= pos)
		{
			end = pos + Titan_WrapUnitBytes(text, pos);
		}
		if (count == 0)
		{
			firstStart = pos;
			firstStop = end;
		}
		if (count == page)
		{
			start = pos;
			stop = end;
		}
		count++;
		pos = end;
	}
	if (count == 0)
	{
		page = 0;
		return 0;
	}
	if (start == -1)
	{
		page = 0;
		start = firstStart;
		stop = firstStop;
	}
	while (stop > start && (text[stop - 1] == ' ' || text[stop - 1] == '\n'))
	{
		stop--;
	}
	int copy = stop - start + 1;
	strcopy(out, copy < maxlen ? copy : maxlen, text[start]);
	return count;
}

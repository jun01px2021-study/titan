// A player's own text (name, custom tag) made safe for one chat line (#1537).
#if defined _titan_common_nametext_included
 #endinput
#endif
#define _titan_common_nametext_included

/** What a name of only filler shows: TF2's own word for a player without one. */
#define TITAN_NAME_EMPTY "unnamed"

/** Bytes to leave out at `text[at]`: 0 for text that stays (Titan_CleanNameText). */
stock int Titan_NameFillerBytes(const char[] text, int at)
{
	int a = text[at] & 0xFF;
	if (a < 0x20 || a == 0x7F)
	{
		return 1;
	}
	if (a == '\\')
	{
		return text[at + 1] == 'n' || text[at + 1] == 'r' ? 2 : 0;
	}
	if (a < 0x80 || text[at + 1] == '\0')
	{
		return 0;
	}
	int b = text[at + 1] & 0xFF;
	if (a == 0xC2)
	{
		return b >= 0x80 && b <= 0x9F ? 2 : 0; // U+0080 to U+009F: control characters
	}
	if (text[at + 2] == '\0')
	{
		return 0;
	}
	int c = text[at + 2] & 0xFF;
	if (a == 0xE2)
	{
		if ((b == 0x96 && c >= 0x80 && c <= 0x9F)     // U+2580 to U+259F: blocks
			|| (b == 0x80 && c >= 0xA8 && c <= 0xAE)  // U+2028 to U+202E: line breaks, text direction
			|| (b == 0xA0 && c == 0x80))              // U+2800: an empty braille cell
		{
			return 3;
		}
		return 0;
	}
	if ((a == 0xE3 && b == 0x85 && c == 0xA4)         // U+3164: an empty letter
		|| (a == 0xEF && b == 0xBF && c == 0xBD))     // U+FFFD: a broken character
	{
		return 3;
	}
	return 0;
}

/**
 * Takes line breaks (real ones and a typed "\n"), control characters, colour
 * bytes and block filler out of a player's own text, in place, and the spaces
 * around it. Letters of every language, symbols and emoji stay. Can leave "".
 */
stock void Titan_CleanNameText(char[] text)
{
	int w = 0;
	int r = 0;
	while (text[r] != '\0')
	{
		int skip = Titan_NameFillerBytes(text, r);
		if (skip > 0)
		{
			r += skip;
			continue;
		}
		text[w++] = text[r++];
	}
	text[w] = '\0';
	TrimString(text);
}

/** The in-game name of `client` through Titan_CleanNameText, never empty. */
stock void Titan_CleanClientName(int client, char[] out, int maxlen)
{
	GetClientName(client, out, maxlen);
	Titan_CleanNameText(out);
	if (out[0] == '\0')
	{
		strcopy(out, maxlen, TITAN_NAME_EMPTY);
	}
}

/** Bytes of the colour code at `text[at]` ("\x07RRGGBB", "\x08RRGGBBAA"), 0 for other text. A cut code counts whole. */
stock int Titan_ColorCodeBytes(const char[] text, int at)
{
	return text[at] == 7 ? 7 : (text[at] == 8 ? 9 : 0);
}

/**
 * The colour code to miss least in `text`, or -1: the one that colours the
 * fewest bytes, the later one of two equals. A code that colours nothing goes
 * first, then the steps of a gradient. The first code with text stays, so a
 * name keeps one colour.
 */
stock int Titan_SpareColorCode(const char[] text, int len)
{
	int best = -1;
	int bestRun = len + 1;
	bool first = true;
	int i = 0;
	while (i < len)
	{
		int code = Titan_ColorCodeBytes(text, i);
		if (code == 0)
		{
			i++;
			continue;
		}
		int run = i + code;
		while (run < len && (text[run] < 1 || text[run] > 8))
		{
			run++;
		}
		int bytes = run - i - code;
		if (bytes > 0 && first)
		{
			first = false;
		}
		else if (bytes <= bestRun)
		{
			best = i;
			bestRun = bytes;
		}
		i = run > i + code ? run : i + code;
	}
	return best;
}

/**
 * Makes styled text fit `maxBytes` (the closing NUL counts) and returns its new
 * length (#1644). Cut in the middle of a colour code, the game reads the next
 * letters as the rest of that code. So colours go first, the least seen one at
 * a time (Titan_SpareColorCode), and only then the end of the text, at a whole
 * letter and never inside a code.
 */
stock int Titan_FitStyled(char[] text, int maxBytes)
{
	int len = strlen(text);
	int room = maxBytes > 1 ? maxBytes - 1 : 0;
	while (len > room)
	{
		int at = Titan_SpareColorCode(text, len);
		if (at == -1)
		{
			break;
		}
		int code = Titan_ColorCodeBytes(text, at);
		if (at + code > len)
		{
			code = len - at;
		}
		len -= code;
		for (int i = at; i < len; i++)
		{
			text[i] = text[i + code];
		}
		text[len] = '\0';
	}
	if (len <= room)
	{
		return len;
	}
	int keep = room;
	while (keep > 0 && (text[keep] & 0xC0) == 0x80)
	{
		keep--;
	}
	for (int i = 0; i < keep; i++)
	{
		int code = Titan_ColorCodeBytes(text, i);
		if (code == 0)
		{
			continue;
		}
		if (i + code > keep)
		{
			keep = i;
			break;
		}
		i += code - 1;
	}
	text[keep] = '\0';
	return keep;
}

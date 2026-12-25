// Long chat lines over more than one SayText2 (titantf/titan#105).
// A chat line is the state tag, rank prefix, tags, styled name and divider plus
// the message. One SayText2 carries TITAN_CHAT_LINE_BYTES - 1 bytes, so a long
// message from a player with a long styled name lost its end. Titan_NextChatPart
// hands out the line in parts that each fit one SayText2:
// - a part ends at a space when there is one in its second half, else at a
//   whole UTF-8 character; never inside a "\x07RRGGBB" or "\x08RRGGBBAA" code,
// - a part after the first starts with "\x01" and the colour in effect where
//   the previous part ended, so the text keeps its chat paint,
// - every part goes through Titan_TidyChatLine (no colour code at its end).
// Titan_PrintLine (titan/common/chat.inc) sends plugin lines the same way, after
// Titan_FitChatLine took colour steps out of the names in them (#2016).
#if defined _titan_common_chatsplit_included
 #endinput
#endif
#define _titan_common_chatsplit_included

#include <titan/common/chat>

/** Most bytes of text two steps of a gradient are joined over: past that a second line reads better. */
#define TITAN_CHAT_STEP_BYTES 16

/** Bytes of the colour code that starts at `text[i]` (0 when it is text). */
stock int Titan_ChatCodeBytes(const char[] text, int i)
{
	int c = text[i];
	if (c == 7)
	{
		return 7;
	}
	if (c == 8)
	{
		return 9;
	}
	return c >= 1 && c <= 6 ? 1 : 0;
}

/**
 * The colour code to miss least in `text`, or -1 (#2016): one that colours
 * nothing, else the step of a gradient that joins the shortest piece of text to
 * the step before it. White and the default colour are the line's own: they, and
 * the first colour after them, stay, so a name, a reward or an amount keeps its colour.
 */
stock int Titan_SpareChatStep(const char[] text, int len)
{
	int best = -1;
	int bestBytes = TITAN_CHAT_STEP_BYTES + 1;
	int before = -1; // bytes the step before this one colours, -1 without one
	int i = 0;
	while (i < len)
	{
		int code = Titan_ChatCodeBytes(text, i);
		if (code == 0)
		{
			i++;
			continue;
		}
		if (i + code >= len)
		{
			return i; // at the end, or cut short there
		}
		int end = i + code;
		while (end < len && Titan_ChatCodeBytes(text, end) == 0)
		{
			end++;
		}
		int bytes = end - i - code;
		if (code > 1 && bytes == 0)
		{
			return i;
		}
		if (code == 1 || strncmp(text[i + 1], "FFFFFF", 6, false) == 0)
		{
			before = -1;
		}
		else
		{
			if (before != -1 && before + bytes < bestBytes)
			{
				best = i;
				bestBytes = before + bytes;
			}
			before = bytes;
		}
		i = end;
	}
	return best;
}

/**
 * Takes colour steps out of a line until it fits `maxBytes` (the closing NUL
 * counts) and returns its new length (#2016). The text itself stays whole: a line
 * that is still too long goes out in parts (Titan_NextChatPart).
 */
stock int Titan_FitChatLine(char[] line, int maxBytes)
{
	int len = strlen(line);
	while (len > maxBytes - 1)
	{
		int at = Titan_SpareChatStep(line, len);
		if (at == -1)
		{
			break;
		}
		int code = Titan_ChatCodeBytes(line, at);
		if (code > len - at)
		{
			code = len - at;
		}
		len -= code;
		for (int i = at; i < len; i++)
		{
			line[i] = line[i + code];
		}
		line[len] = '\0';
	}
	return len;
}

/**
 * What players read of a line that Titan_PrintLine sends, for a log or a test:
 * no colour codes, " / " where the next chat line starts. Returns the parts sent.
 */
stock int Titan_ChatLineText(const char[] text, char[] out, int maxlen)
{
	char line[TITAN_CHAT_FULL_BYTES], part[TITAN_CHAT_PRINT_BYTES];
	strcopy(line, sizeof(line), text);
	Titan_FitChatLine(line, sizeof(part));
	int parts = 0;
	int w = 0;
	int pos = 0;
	for (int n = 0; n < TITAN_CHAT_MAX_PARTS && line[pos] != '\0'; n++)
	{
		if (Titan_NextChatPart(line, pos, part, sizeof(part)) == 0)
		{
			continue;
		}
		if (parts++ > 0)
		{
			w += strcopy(out[w], maxlen - w, " / ");
		}
		int i = 0;
		while (part[i] != '\0' && w < maxlen - 1)
		{
			int code = Titan_ChatCodeBytes(part, i);
			if (code == 0)
			{
				out[w++] = part[i++];
				continue;
			}
			i += code;
		}
	}
	out[w] = '\0';
	return parts;
}

/** The colour in effect at byte `pos` of `line` (the last whole code before it), or "". */
stock void Titan_ChatColorAt(const char[] line, int pos, char[] color, int maxlen)
{
	color[0] = '\0';
	int i = 0;
	while (i < pos && line[i] != '\0')
	{
		int code = Titan_ChatCodeBytes(line, i);
		if (code > 0)
		{
			if (i + code > pos)
			{
				break;
			}
			int copy = code + 1 < maxlen ? code + 1 : maxlen;
			strcopy(color, copy, line[i]);
			i += code;
			continue;
		}
		i++;
	}
}

/**
 * Writes the next part of `line` from byte `pos` into `part` and moves `pos`
 * past it. Returns the part's length; 0 when the line is used up (pos at its
 * end). A part can also be 0 bytes when only colour codes were left: skip it.
 * The first part is the line itself when the whole line fits.
 */
stock int Titan_NextChatPart(const char[] line, int &pos, char[] part, int maxlen = TITAN_CHAT_LINE_BYTES)
{
	int len = strlen(line);
	if (pos >= len)
	{
		part[0] = '\0';
		return 0;
	}
	char prefix[16];
	if (pos > 0)
	{
		char color[12];
		Titan_ChatColorAt(line, pos, color, sizeof(color));
		Format(prefix, sizeof(prefix), "\x01%s", color);
	}
	int budget = maxlen - 1 - strlen(prefix);
	int end = len;
	int next = len;
	if (len - pos > budget)
	{
		int fit = pos;
		int space = -1;
		int i = pos;
		while (i < len)
		{
			int step = Titan_ChatCodeBytes(line, i);
			if (step == 0)
			{
				step = 1;
				while (i + step < len && (line[i + step] & 0xC0) == 0x80)
				{
					step++;
				}
			}
			if (i + step - pos > budget)
			{
				break;
			}
			if (line[i] == ' ' && i - pos >= budget / 2)
			{
				space = i;
			}
			i += step;
			fit = i;
		}
		if (space != -1)
		{
			end = space;
			next = space + 1;
		}
		else
		{
			end = fit;
			next = fit;
		}
		while (next < len && line[next] == ' ')
		{
			next++;
		}
	}
	int prefixLen = strlen(prefix);
	strcopy(part, maxlen, prefix);
	int w = prefixLen;
	for (int r = pos; r < end && w < maxlen - 1; r++)
	{
		part[w++] = line[r];
	}
	part[w] = '\0';
	pos = next;
	return Titan_TidyChatLine(part, maxlen);
}

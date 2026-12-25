// Chat replacements (titantf/titan#177): one rule of the staff list over one
// chat line. Pure text work, tested in tests/test-titan-chat-replace.sp. The
// same rules in TypeScript, for the website: packages/contracts/src/chat-replace.ts;
// scripts/game/chat-replace.test.ts keeps the modes and sizes equal.
//
// Matching is plain text and ignores capital letters. `kept` marks the bytes of
// @names (0 = free text, else the number of the name): no rule changes those,
// except one that swaps the whole message. A line never grows past
// REPLACE_LINE_SIZE; a longer one is cut after a whole letter or name.

#define REPLACE_CONTAINS     0
#define REPLACE_WORD         1
#define REPLACE_EXACT        2
/** Bytes of a rule's texts with their end, and rules a server reads. */
#define REPLACE_PATTERN_SIZE 65
#define REPLACE_TEXT_SIZE    129
#define REPLACE_RULES_MAX    200
/** A chat line as typed (CHAT_MAX_MESSAGE). */
#define REPLACE_LINE_SIZE    256

/** "contains", "word" or "exact" as a number; -1 for a mode this plugin does not know. */
int Replace_Mode(const char[] name)
{
	if (StrEqual(name, "contains"))
	{
		return REPLACE_CONTAINS;
	}
	if (StrEqual(name, "word"))
	{
		return REPLACE_WORD;
	}
	return StrEqual(name, "exact") ? REPLACE_EXACT : -1;
}

/**
 * The small letter of a capital written in two bytes (`lead`, `tail`): accents,
 * Polish, Greek and Cyrillic. A small letter always takes two bytes as well, so
 * a folded line keeps the places of the original.
 */
static void Replace_FoldPair(int &lead, int &tail)
{
	switch (lead)
	{
		case 0xC3:
		{
			if (tail >= 0x80 && tail <= 0x9E && tail != 0x97)
			{
				tail += 0x20;
			}
		}
		case 0xC4:
		{
			bool even = (tail & 1) == 0;
			if ((even && (tail <= 0xAE || (tail >= 0xB2 && tail <= 0xB6))) || (!even && tail >= 0xB9 && tail <= 0xBD))
			{
				tail++;
			}
		}
		case 0xC5:
		{
			bool even = (tail & 1) == 0;
			if ((even && tail >= 0x8A && tail <= 0xB6) || (!even && ((tail >= 0x81 && tail <= 0x87) || (tail >= 0xB9 && tail <= 0xBD))))
			{
				tail++;
			}
		}
		case 0xCE:
		{
			if (tail >= 0x91 && tail <= 0x9F)
			{
				tail += 0x20;
			}
			else if (tail >= 0xA0 && tail <= 0xAB && tail != 0xA2)
			{
				lead = 0xCF;
				tail -= 0x20;
			}
		}
		case 0xD0:
		{
			if (tail <= 0x8F)
			{
				lead = 0xD1;
				tail += 0x10;
			}
			else if (tail <= 0x9F)
			{
				tail += 0x20;
			}
			else if (tail <= 0xAF)
			{
				lead = 0xD1;
				tail -= 0x20;
			}
		}
	}
}

/** `text` in small letters, byte for byte in the same place. */
void Replace_Fold(const char[] text, char[] out, int maxlen)
{
	int i = 0;
	while (i < maxlen - 1 && text[i] != '\0')
	{
		int lead = text[i];
		int tail = text[i + 1];
		if (lead < 0xC3 || (tail & 0xC0) != 0x80 || i + 1 >= maxlen - 1)
		{
			out[i++] = lead >= 'A' && lead <= 'Z' ? lead + 32 : lead;
			continue;
		}
		Replace_FoldPair(lead, tail);
		out[i++] = lead;
		out[i++] = tail;
	}
	out[i] = '\0';
}

/** The first byte of a letter or a digit; signs and emoji end a word. */
static bool Replace_IsWordByte(int c)
{
	if (c < 0x80)
	{
		return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_';
	}
	// Two-byte letters without the loose accents (CC, CD), three-byte ones without the symbols (E2).
	return (c >= 0xC3 && c <= 0xDF && c != 0xCC && c != 0xCD) || c == 0xE0 || c == 0xE1 || (c >= 0xE3 && c <= 0xED);
}

/** Whether text[at..end) stands as a word of its own. */
static bool Replace_IsWord(const char[] text, int at, int end)
{
	if (Replace_IsWordByte(text[end]))
	{
		return false;
	}
	int before = at - 1;
	while (before > 0 && (text[before] & 0xC0) == 0x80)
	{
		before--;
	}
	return before < 0 || !Replace_IsWordByte(text[before]);
}

/** Where the rule applies next, from `from` on; -1 for nowhere. `folded` and `pattern` are in small letters. */
static int Replace_Find(const char[] folded, const char[] kept, int from, int mode, const char[] pattern, int len)
{
	int at = from;
	int next;
	while ((next = StrContains(folded[at], pattern)) != -1)
	{
		at += next;
		bool isFree = true;
		for (int i = at; i < at + len; i++)
		{
			isFree = isFree && kept[i] == 0;
		}
		if (isFree && (mode != REPLACE_WORD || Replace_IsWord(folded, at, at + len)))
		{
			return at;
		}
		at++;
	}
	return -1;
}

/** Whether the line, without the spaces around it, is `pattern` and nothing else. */
static bool Replace_IsWhole(const char[] folded, const char[] pattern, int len)
{
	int start = 0;
	while (IsCharSpace(folded[start]))
	{
		start++;
	}
	if (strncmp(folded[start], pattern, len) != 0)
	{
		return false;
	}
	int end = start + len;
	while (IsCharSpace(folded[end]))
	{
		end++;
	}
	return folded[end] == '\0';
}

/** Adds one byte to the new line; false when it is full. */
static bool Replace_Put(char[] out, char[] marks, int &w, int c, int mark)
{
	if (w >= REPLACE_LINE_SIZE - 1)
	{
		return false;
	}
	out[w] = c;
	marks[w++] = mark;
	return true;
}

/** Takes the half letter or half name off the end of a full line, whose next byte is `c`. */
static void Replace_TrimEnd(const char[] out, const char[] marks, int &w, int c, int mark)
{
	if (mark != 0)
	{
		while (w > 0 && marks[w - 1] == mark)
		{
			w--;
		}
		return;
	}
	if ((c & 0xC0) != 0x80)
	{
		return;
	}
	while (w > 0 && (out[w - 1] & 0xC0) == 0x80)
	{
		w--;
	}
	w = w > 0 ? w - 1 : 0;
}

/**
 * One rule over `text` (REPLACE_LINE_SIZE bytes, like `kept`). `pattern` comes
 * from Replace_Fold. What the rule wrote is not read again by it. True when it
 * changed the line.
 */
bool Replace_Rule(char[] text, char[] kept, int mode, const char[] pattern, const char[] replacement)
{
	int len = strlen(pattern);
	if (len == 0)
	{
		return false;
	}
	char folded[REPLACE_LINE_SIZE];
	Replace_Fold(text, folded, sizeof(folded));
	if (mode == REPLACE_EXACT)
	{
		if (!Replace_IsWhole(folded, pattern, len))
		{
			return false;
		}
		strcopy(text, REPLACE_LINE_SIZE, replacement);
		for (int i = 0; i < REPLACE_LINE_SIZE; i++)
		{
			kept[i] = 0;
		}
		return true;
	}
	int at = Replace_Find(folded, kept, 0, mode, pattern, len);
	if (at == -1)
	{
		return false;
	}
	char out[REPLACE_LINE_SIZE], marks[REPLACE_LINE_SIZE];
	int w = 0;
	int i = 0;
	bool room = true;
	while (room && text[i] != '\0')
	{
		if (i != at)
		{
			room = Replace_Put(out, marks, w, text[i], kept[i]);
			if (!room)
			{
				Replace_TrimEnd(out, marks, w, text[i], kept[i]);
			}
			i++;
			continue;
		}
		for (int r = 0; room && replacement[r] != '\0'; r++)
		{
			room = Replace_Put(out, marks, w, replacement[r], 0);
			if (!room)
			{
				Replace_TrimEnd(out, marks, w, replacement[r], 0);
			}
		}
		i += len;
		at = Replace_Find(folded, kept, i, mode, pattern, len);
	}
	out[w] = '\0';
	strcopy(text, REPLACE_LINE_SIZE, out);
	for (int n = 0; n < REPLACE_LINE_SIZE; n++)
	{
		// Two lines, not one choice: spcomp makes a number of the choice, and a char cannot take it.
		if (n < w)
		{
			kept[n] = marks[n];
		}
		else
		{
			kept[n] = 0;
		}
	}
	return true;
}

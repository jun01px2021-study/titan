// Rainbow chat colours (Titan+, titantf/titan#168): the tag, the name and the
// message of a chat line coloured letter by letter. Pure text work, tested in
// tests/test-titan-chat-rainbow.sp. The same rules in TypeScript, for lines
// written on the website: apps/server/src/services/chat/rainbow.ts.
//
// format.sp, custom-tag.sp and say.sp put a rainbow part between two marks and
// Rainbow_Paint turns the marked line into the line that is sent:
//   \x0E <plain colour code> text \x0F
// The marks never leave the plugin. Say_FormatStyled takes them out of what the
// player typed, so nobody can write one.
//
// A colour code is 7 bytes. One SayText2 carries 252 bytes of text and a whole
// line is at most 511, so not every letter can have its own code. The line gets
// one code per letter when that fits, else fewer codes with more letters each.
// It never needs more chat lines than the same line without rainbow, and it is
// sent without rainbow when not even one code per part fits. So no text is lost.
// Spaces get no code. A code goes only in front of a whole letter: a UTF-8
// character with its accents and joined emoji. Colours the text already has
// (a mentioned player's name, a typed colour) stay as they are.

#define RAINBOW_OPEN       0x0E
#define RAINBOW_CLOSE      0x0F
#define RAINBOW_OPEN_TEXT  "\x0E"
#define RAINBOW_CLOSE_TEXT "\x0F"
/** Rainbow parts of one line: tag, name and message. */
#define RAINBOW_SPANS      3
/** A whole styled line (CHAT_MAX_FORMATTED). */
#define RAINBOW_LINE_SIZE  512
/** The same with the server tag another server prints in front. */
#define RAINBOW_PROBE_SIZE 672
#define RAINBOW_CODE_SIZE  12
#define RAINBOW_STOPS      7

/** Light colours: each reads at 6:1 or more on black, as the chat box is dark. */
static const int g_iRainbowStops[RAINBOW_STOPS] =
{
	0xFF6B6B, 0xFFA94D, 0xFFE066, 0x69DB7C, 0x4DD2FF, 0x7AA2FF, 0xC58BFF
};

/** Where Rainbow_Walk is in the line. */
enum struct RainbowPen
{
	int span;                      // rainbow part, -1 before the first
	bool open;                     // inside a rainbow part
	bool ours;                     // the text here takes the rainbow, not a colour of its own
	bool pending;                  // the plain colour must be sent before the next plain letter
	int run;                       // the rainbow colour in effect, -1 for none
	int w;                         // bytes written
	char base[RAINBOW_CODE_SIZE];  // the plain colour of this rainbow part
	char color[RAINBOW_CODE_SIZE]; // the plain colour in effect
}

/** Take the marks out of `text`: what a player typed, or a line without rainbow. */
void Rainbow_StripMarks(char[] text)
{
	int w = 0;
	for (int i = 0; text[i] != '\0'; i++)
	{
		if (text[i] != RAINBOW_OPEN && text[i] != RAINBOW_CLOSE)
		{
			text[w++] = text[i];
		}
	}
	text[w] = '\0';
}

/** The colour code of step `run` of `runs`: the first is red, the last is purple. */
void Rainbow_Color(int run, int runs, char[] out, int maxlen)
{
	int rgb[3];
	Titan_GradientAt(g_iRainbowStops, RAINBOW_STOPS, runs > 1 ? float(run) / float(runs - 1) : 0.0, rgb);
	FormatEx(out, maxlen, "\x07%02X%02X%02X", rgb[0], rgb[1], rgb[2]);
}

static int Rainbow_CharBytes(const char[] text, int i)
{
	int bytes = 1;
	while ((text[i + bytes] & 0xC0) == 0x80)
	{
		bytes++;
	}
	return bytes;
}

/** Bytes of a blank at `text[i]` (space, control byte, no-break space), 0 for a letter. */
static int Rainbow_BlankBytes(const char[] text, int i)
{
	if (text[i] <= ' ')
	{
		return 1;
	}
	return text[i] == 0xC2 && text[i + 1] == 0xA0 ? 2 : 0;
}

/** Bytes at `text[i]` that belong to the letter before: an accent, an emoji's skin tone, a joined emoji. */
static int Rainbow_JoinedBytes(const char[] text, int i)
{
	int a = text[i];
	if (a != 0xCC && a != 0xCD && a != 0xE2 && a != 0xEF && a != 0xF0)
	{
		return 0;
	}
	int b = text[i + 1];
	if (a == 0xCC || a == 0xCD)
	{
		return b >= 0x80 && b <= (a == 0xCC ? 0xBF : 0xAF) ? 2 : 0;
	}
	int c = 0;
	if (b != 0)
	{
		c = text[i + 2];
	}
	if (a == 0xEF)
	{
		return b == 0xB8 && (c == 0x8E || c == 0x8F) ? 3 : 0;
	}
	if (a == 0xE2)
	{
		if (b != 0x80 || c != 0x8D)
		{
			return 0;
		}
		return Rainbow_BlankBytes(text, i + 3) > 0 ? 3 : 3 + Rainbow_CharBytes(text, i + 3);
	}
	int d = 0;
	if (c != 0)
	{
		d = text[i + 3];
	}
	return b == 0x9F && c == 0x8F && d >= 0xBB && d <= 0xBF ? 4 : 0;
}

/** Bytes of the whole letter at `text[i]`. */
static int Rainbow_LetterBytes(const char[] text, int i)
{
	int bytes = Rainbow_CharBytes(text, i);
	int joined = Rainbow_JoinedBytes(text, i + bytes);
	while (joined > 0)
	{
		bytes += joined;
		joined = Rainbow_JoinedBytes(text, i + bytes);
	}
	return bytes;
}

/** Copy the colour code at `text[i]`. Returns its bytes, less when the text ends inside it. */
static int Rainbow_CopyCode(const char[] text, int i, char[] code)
{
	int size = Titan_ChatCodeBytes(text, i);
	int bytes = 0;
	while (bytes < size && text[i + bytes] != '\0')
	{
		code[bytes] = text[i + bytes];
		bytes++;
	}
	code[bytes] = '\0';
	return bytes;
}

/** Write `bytes` of `text` from `from`. False when they do not fit. `maxlen` 0 only counts. */
static bool Rainbow_Put(RainbowPen pen, char[] out, int maxlen, const char[] text, int from, int bytes)
{
	if (maxlen == 0)
	{
		return true;
	}
	if (pen.w + bytes >= maxlen)
	{
		return false;
	}
	for (int i = 0; i < bytes; i++)
	{
		out[pen.w++] = text[from + i];
	}
	return true;
}

/** Start the next rainbow part. Its plain colour code is kept back. Returns the code's bytes. */
static int Rainbow_Begin(RainbowPen pen, const char[] line, int i)
{
	pen.open = pen.span + 1 < RAINBOW_SPANS;
	if (!pen.open)
	{
		return 0;
	}
	pen.span++;
	pen.ours = true;
	pen.run = -1;
	int bytes = 0;
	if (Titan_ChatCodeBytes(line, i) > 0)
	{
		bytes = Rainbow_CopyCode(line, i, pen.color);
		pen.pending = true;
	}
	strcopy(pen.base, sizeof(RainbowPen::base), pen.color);
	return bytes;
}

/**
 * Write `line` with rainbow part `s` in `runs[s]` colours. `letters` is the
 * count of an earlier walk; `maxlen` 0 only counts the letters into `seen`.
 * Returns the length, -1 when it does not fit `out`.
 */
static int Rainbow_Walk(const char[] line, const int runs[RAINBOW_SPANS], const int letters[RAINBOW_SPANS],
	int seen[RAINBOW_SPANS], char[] out, int maxlen)
{
	RainbowPen pen;
	pen.span = -1;
	pen.run = -1;
	strcopy(pen.color, sizeof(RainbowPen::color), "\x01");
	for (int s = 0; s < RAINBOW_SPANS; s++)
	{
		seen[s] = 0;
	}
	char code[RAINBOW_CODE_SIZE];
	int i = 0;
	while (line[i] != '\0')
	{
		if (line[i] == RAINBOW_OPEN)
		{
			i++;
			i += Rainbow_Begin(pen, line, i);
			continue;
		}
		if (line[i] == RAINBOW_CLOSE)
		{
			pen.open = false;
			i++;
			continue;
		}
		if (Titan_ChatCodeBytes(line, i) > 0)
		{
			int size = Rainbow_CopyCode(line, i, code);
			i += size;
			strcopy(pen.color, sizeof(RainbowPen::color), code);
			pen.run = -1;
			// The plain colour again (after a mentioned name): the rainbow goes on.
			pen.ours = pen.open && StrEqual(code, pen.base, false);
			pen.pending = pen.ours;
			if (!pen.ours && !Rainbow_Put(pen, out, maxlen, code, 0, size))
			{
				return -1;
			}
			continue;
		}
		int bytes = Rainbow_BlankBytes(line, i);
		if (bytes == 0)
		{
			bytes = Rainbow_LetterBytes(line, i);
			if (pen.open && pen.ours)
			{
				int s = pen.span;
				int run = letters[s] > 0 ? seen[s] * runs[s] / letters[s] : 0;
				seen[s]++;
				if (run != pen.run)
				{
					pen.run = run;
					pen.pending = true;
					Rainbow_Color(run, runs[s], code, sizeof(code));
					if (!Rainbow_Put(pen, out, maxlen, code, 0, strlen(code)))
					{
						return -1;
					}
				}
			}
			else if (pen.pending)
			{
				pen.pending = false;
				if (!Rainbow_Put(pen, out, maxlen, pen.color, 0, strlen(pen.color)))
				{
					return -1;
				}
			}
		}
		if (!Rainbow_Put(pen, out, maxlen, line, i, bytes))
		{
			return -1;
		}
		i += bytes;
	}
	if (maxlen > 0)
	{
		out[pen.w] = '\0';
	}
	return pen.w;
}

/** Chat lines `line` is sent in after `before` bytes of server tag (titan/common/chatsplit.inc). */
int Rainbow_Parts(const char[] line, int before)
{
	char probe[RAINBOW_PROBE_SIZE], part[TITAN_CHAT_LINE_BYTES];
	if (before + strlen(line) >= sizeof(probe))
	{
		return TITAN_CHAT_MAX_PARTS + 1;
	}
	for (int i = 0; i < before; i++)
	{
		probe[i] = 'x';
	}
	strcopy(probe[before], sizeof(probe) - before, line);
	int len = strlen(probe);
	int parts = 0;
	int pos = 0;
	while (pos < len && parts <= TITAN_CHAT_MAX_PARTS)
	{
		if (Titan_NextChatPart(probe, pos, part) > 0)
		{
			parts++;
		}
	}
	return parts;
}

/** Paint the marked parts of `line` (see the top). `before`: bytes another server prints in front of it. */
void Rainbow_Paint(char[] line, int maxlen, int before = 0)
{
	char marked[RAINBOW_LINE_SIZE], drawn[RAINBOW_LINE_SIZE];
	strcopy(marked, sizeof(marked), line);
	Rainbow_StripMarks(line);
	if (strlen(marked) == strlen(line))
	{
		return;
	}
	int letters[RAINBOW_SPANS], runs[RAINBOW_SPANS], seen[RAINBOW_SPANS];
	Rainbow_Walk(marked, runs, runs, letters, drawn, 0);
	int total = 0;
	for (int s = 0; s < RAINBOW_SPANS; s++)
	{
		total += letters[s];
	}
	int parts = Rainbow_Parts(line, before);
	if (total == 0 || parts > TITAN_CHAT_MAX_PARTS)
	{
		return;
	}
	int size = maxlen < sizeof(drawn) ? maxlen : sizeof(drawn);
	int room = parts * (TITAN_CHAT_LINE_BYTES - 1) - before;
	if (room > size - 1)
	{
		room = size - 1;
	}
	// The most codes there can be room for; the walk below says how many really fit.
	int most = (room - strlen(line)) / 7 + 2 * RAINBOW_SPANS;
	for (int wanted = total < most ? total : most; wanted > 0; wanted--)
	{
		for (int s = 0; s < RAINBOW_SPANS; s++)
		{
			int least = letters[s] < 2 ? letters[s] : 2;
			runs[s] = wanted * letters[s] / total;
			if (runs[s] < least)
			{
				runs[s] = least;
			}
		}
		if (Rainbow_Walk(marked, runs, letters, seen, drawn, size) != -1 && Rainbow_Parts(drawn, before) <= parts)
		{
			strcopy(line, maxlen, drawn);
			return;
		}
	}
}

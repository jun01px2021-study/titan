// titan-hud: the lines of the aim text (#1615), with no game state. Included by
// titan-hud.sp before item-cards.sp and target.sp, and by
// tests/test-titan-hud.sp. Needs <titan/common/utf8> first.
//
// The block stands right of the crosshair and just below it, as wide as fits
// between a character in third person and the side panel at 16:9, 16:10 and 4:3.
// Line by line:
//   the Hud Title   drawn by item-cards.sp in its own colour, at the same place:
//                   the block leaves its first line empty for it
//   Level ...
//   the worn title  left out while it floats over the head for this viewer
//   the status      one or two lines
//   Badge: ...      one or two lines
//   AFK for ...
// Never an empty line between them, and never more than TARGET_LINES, so the
// block ends above the ammo and the meters.

#define TARGET_HUD_X 0.57
#define TARGET_HUD_Y 0.55
#define TARGET_WIDTH 24       // characters per line
#define TARGET_LINES 6
#define TARGET_GREY 215       // the lines under the title are a little quieter than white
#define TARGET_TEXT_LEN 320

static int Target_CountLines(const char[] text)
{
	if (text[0] == '\0')
	{
		return 0;
	}
	int lines = 1;
	for (int i = 0; text[i] != '\0'; i++)
	{
		if (text[i] == '\n')
		{
			lines++;
		}
	}
	return lines;
}

/** Adds `text`, wrapped to at most `most` lines, on a new line of `out`; takes its lines off `left`. */
static void Target_Add(char[] out, int maxlen, const char[] text, int most, int &left)
{
	char wrapped[128];
	if (most <= 0)
	{
		return;
	}
	Titan_Wrap(text, wrapped, sizeof(wrapped), TARGET_WIDTH, most);
	Titan_Utf8Clean(wrapped);
	int lines = Target_CountLines(wrapped);
	if (lines == 0)
	{
		return;
	}
	if (out[0] != '\0')
	{
		StrCat(out, maxlen, "\n");
	}
	StrCat(out, maxlen, wrapped);
	left -= lines;
}

static int Target_Least(int a, int b)
{
	return a < b ? a : b;
}

/** The aim text of a player; an empty text has no line. `titled`: their Hud Title takes the first line. */
void Target_Lines(bool titled, const char[] level, const char[] ranks, const char[] status, const char[] badge,
	const char[] afk, char[] out, int maxlen)
{
	int left = TARGET_LINES;
	out[0] = '\0';
	if (titled)
	{
		strcopy(out, maxlen, " ");
		left--;
	}
	char line[128];
	FormatEx(line, sizeof(line), "Level %s", level);
	Target_Add(out, maxlen, line, 1, left);
	Target_Add(out, maxlen, ranks, 1, left);
	int keep = afk[0] != '\0' ? 1 : 0; // the AFK line is last and always fits
	int badgeKeep = badge[0] != '\0' ? 1 : 0;
	Target_Add(out, maxlen, status, Target_Least(2, left - keep - badgeKeep), left);
	if (badge[0] != '\0')
	{
		FormatEx(line, sizeof(line), "Badge: %s", badge);
		Target_Add(out, maxlen, line, Target_Least(2, left - keep), left);
	}
	Target_Add(out, maxlen, afk, 1, left);
}

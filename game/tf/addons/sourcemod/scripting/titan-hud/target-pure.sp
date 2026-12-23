// titan-hud: the lines of the aim text (#1615), with no game state. Included by
// titan-hud.sp before item-cards.sp and target.sp, and by
// tests/test-titan-hud.sp. Needs <titan/common/utf8> first.
//
// The block is centred under the crosshair (every line on its own). A Hud Title
// (item-cards.sp) stands above it with about one empty line between, and moves
// the block a little down, so the title is clear of the crosshair. Line by line:
//   Level ... and the worn title, which is left out while it floats over the
//   head for this viewer; on a line of its own when both are too long for one
//   the status      two lines when there is room
//   Badge: ...      without the word "Badge" when it would not fit with it
//   AFK for ...     takes the badge's line when all are used
// One empty line stands before the badge, or before the AFK line without one, as
// it always did. Never more than TARGET_LINES lines of text besides it: another
// would touch the cloak and feign meter of HUDs that draw it near the middle.
// The last line stands between the health and ammo numbers of such HUDs, so it
// is shorter.

#define TITLE_HUD_Y 0.525     // the Hud Title
#define TARGET_HUD_Y 0.57     // the block without a Hud Title
#define TARGET_HUD_Y_LOW 0.595 // the block under a Hud Title
#define TARGET_WIDTH 36       // characters per line
#define TARGET_WIDTH_LAST 30  // characters on the last line
#define TARGET_LINES 3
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

/** The characters that fit on the next line when `left` lines are free. */
static int Target_Width(int left)
{
	return left <= 1 ? TARGET_WIDTH_LAST : TARGET_WIDTH;
}

/** Adds `text`, wrapped to at most `most` lines, on a new line of `out`; takes its lines off `left`. */
static void Target_Add(char[] out, int maxlen, const char[] text, int most, int &left)
{
	char wrapped[128];
	if (most <= 0)
	{
		return;
	}
	int width = Target_Width(left);
	if (most > 1 && strlen(text) > width)
	{
		width = TARGET_WIDTH_LAST; // its second line can be the last one
	}
	Titan_Wrap(text, wrapped, sizeof(wrapped), width, most);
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

/** The empty line before the badge or the AFK line; the next Target_Add ends it. */
static void Target_Gap(char[] out, int maxlen)
{
	if (out[0] != '\0')
	{
		StrCat(out, maxlen, "\n ");
	}
}

static int Target_Least(int a, int b)
{
	return a < b ? a : b;
}

/** The aim text of a player; an empty text has no line. */
void Target_Lines(const char[] level, const char[] ranks, const char[] status, const char[] badge, const char[] afk,
	char[] out, int maxlen)
{
	int left = TARGET_LINES;
	out[0] = '\0';
	char line[128];
	FormatEx(line, sizeof(line), "Level %s", level);
	bool joined = ranks[0] != '\0' && strlen(line) + 1 + strlen(ranks) <= TARGET_WIDTH;
	if (joined)
	{
		Format(line, sizeof(line), "%s %s", line, ranks);
	}
	Target_Add(out, maxlen, line, 1, left);
	if (!joined)
	{
		Target_Add(out, maxlen, ranks, 1, left);
	}
	int keep = afk[0] != '\0' ? 1 : 0; // the AFK line is last and always fits
	int most = Target_Least(2, left - keep);
	if (badge[0] != '\0' && most > 1)
	{
		most--;
	}
	Target_Add(out, maxlen, status, most, left);
	if (badge[0] != '\0' && left > keep)
	{
		FormatEx(line, sizeof(line), "Badge: %s", badge);
		if (strlen(line) > Target_Width(left))
		{
			strcopy(line, sizeof(line), badge);
		}
		Target_Gap(out, maxlen);
		Target_Add(out, maxlen, line, Target_Least(2, left - keep), left);
	}
	else if (keep > 0)
	{
		Target_Gap(out, maxlen);
	}
	Target_Add(out, maxlen, afk, 1, left);
}

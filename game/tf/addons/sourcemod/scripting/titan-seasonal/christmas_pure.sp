// titan-seasonal: the pure part of the Christmas Day event (titantf/titan#1611):
// when it is 25 December somewhere, and the letters' colours. Unix seconds and
// UTC only, as for the New Year (newyear_pure.sp, needed first). Included by
// titan-seasonal.sp and by tests/test-titan-seasonal.sp (`bun run game:test:sm`).

#define XM_TEXT        "Merry Christmas"
#define XM_LETTERS     14    // the letters of XM_TEXT, without its space
#define XM_FIRST_ZONE  14    // hours ahead of UTC where the 25th starts first (Kiritimati)
#define XM_LAST_ZONE   -12   // and where it ends last (Baker Island)
#define XM_PERIOD      40    // seconds for the colours to go red, green and back to red
#define XM_STEP        2     // seconds between two colour changes: each one goes to every player (#900)
#define XM_WIDTH       9.4   // the words' width per text size (598 font units, 64 per size)
#define XM_AREA_SHARE  0.35  // the part of the play area's longer side the words span in the sky
#define XM_SIZE_MIN    64.0  // the smallest text size in the sky, 600 units wide
#define XM_SIZE_MAX    160.0 // and the biggest, 1500 units wide

stock const int g_iXMRed[3] = { 255, 40, 40 };
stock const int g_iXMGreen[3] = { 40, 220, 80 };

/** The 50 hours of `year` in which it is 25 December somewhere (`end` is the first second after). */
void XM_Window(int year, int &start, int &end)
{
	int day = NY_DaysFromCivil(year, 12, 25);
	start = day * 86400 - XM_FIRST_ZONE * 3600;
	end = (day + 1) * 86400 - XM_LAST_ZONE * 3600;
}

/** It is 25 December somewhere at `now`. */
bool XM_Active(int now)
{
	int start, end;
	XM_Window(NY_YearOf(now), start, end);
	return now >= start && now < end;
}

/** The window running at `now`, else the next one. */
void XM_NextWindow(int now, int &start, int &end)
{
	int year = NY_YearOf(now);
	XM_Window(year, start, end);
	if (now >= end)
	{
		XM_Window(year + 1, start, end);
	}
}

/**
 * The text size of the words in the sky over a play area whose longer side is
 * `extent`: the whole of them fits in view. Not the New Year clock's size,
 * which fills the sky on purpose (#1301).
 */
float XM_TextSize(float extent)
{
	float size = extent * XM_AREA_SHARE / XM_WIDTH;
	return size < XM_SIZE_MIN ? XM_SIZE_MIN : (size > XM_SIZE_MAX ? XM_SIZE_MAX : size);
}

/** A text size to try over an objective: never bigger than the words would be in the sky. */
float XM_LowTextSize(float size, float extent)
{
	float most = XM_TextSize(extent);
	return size < most ? size : most;
}

/**
 * The colour of a letter at `centre` (0 left .. 1 right) of the words, at
 * `now`: a wave from red to green and back that spans half its length across
 * the words and moves left to right, a step every XM_STEP seconds. Mixed as light, so the middle stays bright.
 */
void XM_LetterColor(int now, float centre, int rgb[3])
{
	int step = now % XM_PERIOD / XM_STEP * XM_STEP;
	float phase = centre * 0.5 - float(step) / float(XM_PERIOD);
	if (phase < 0.0)
	{
		phase += 1.0;
	}
	float green = phase < 0.5 ? phase * 2.0 : 2.0 - phase * 2.0;
	for (int i = 0; i < 3; i++)
	{
		float a = float(g_iXMRed[i]), b = float(g_iXMGreen[i]);
		rgb[i] = RoundToNearest(SquareRoot(a * a * (1.0 - green) + b * b * green));
	}
}

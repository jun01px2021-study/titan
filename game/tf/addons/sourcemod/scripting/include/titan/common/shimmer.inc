// The animated gradient shimmer for in-game text (#1256): one helper with
// colour sets, so every shimmering text uses the same code. The caller asks
// for the colour at a time (game time) and sends it to its text, for example
// a point_worldtext (worldtext.inc) a few times a second. Pure: no game state.
// - TITAN_SHIMMER_PLUS: the Titan+ gradient (#1159), the same seven stops as
//   the site's --titan-accent token (packages/ui/src/styles/titan-accent.css),
//   in the same order, looping back to the first. All of them read on black
//   well above 4.5:1.
// - TITAN_SHIMMER_RAINBOW: the old 2026 rainbow band.
// Title gradients (#1343) are data instead of a set: 2 to 8 stops, a period
// and a mode (sweep: letter by letter, moving left to right; pulse: the whole
// word at once), from the snapshot's spec "<sweep|pulse> <seconds> <RRGGBB>..."
// (contracts/title-gradient.ts, the same maths as titleGradientColourAt).
#if defined _titan_common_shimmer_included
 #endinput
#endif
#define _titan_common_shimmer_included

#define TITAN_SHIMMER_NONE     0
#define TITAN_SHIMMER_RAINBOW  1
#define TITAN_SHIMMER_PLUS     2

#define TITAN_SHIMMER_STOPS    7
#define TITAN_SHIMMER_PERIOD   7.0   // seconds for one loop through every stop

static const int g_iShimmerStops[3][TITAN_SHIMMER_STOPS] =
{
	{ 0xFFFFFF, 0xFFFFFF, 0xFFFFFF, 0xFFFFFF, 0xFFFFFF, 0xFFFFFF, 0xFFFFFF },
	{ 0xFFB857, 0xFF50AD, 0xE036FF, 0x737EFF, 0x3EF1FF, 0x69FFA0, 0xD2FF50 },
	{ 0x9EFFEF, 0xD1FFD6, 0xFFF8AD, 0xA3EDFF, 0xBDBDFF, 0xFFB8EB, 0xFFDDA3 },
};

/** Stop `index` (wrapped) of colour set `set` as r, g, b. */
stock void Titan_ShimmerStop(int set, int index, int rgb[3])
{
	if (set < 0 || set > TITAN_SHIMMER_PLUS)
	{
		set = TITAN_SHIMMER_NONE;
	}
	index %= TITAN_SHIMMER_STOPS;
	if (index < 0)
	{
		index += TITAN_SHIMMER_STOPS;
	}
	int value = g_iShimmerStops[set][index];
	rgb[0] = (value >> 16) & 0xFF;
	rgb[1] = (value >> 8) & 0xFF;
	rgb[2] = value & 0xFF;
}

/**
 * The colour of set `set` at `time` seconds: a smooth blend between two
 * neighbouring stops, one loop every `period` seconds.
 */
stock void Titan_ShimmerColor(int set, float time, int rgb[3], float period = TITAN_SHIMMER_PERIOD)
{
	if (period <= 0.0)
	{
		period = TITAN_SHIMMER_PERIOD;
	}
	float loops = time / period;
	float pos = (loops - RoundToFloor(loops)) * float(TITAN_SHIMMER_STOPS);
	int index = RoundToFloor(pos);
	float part = pos - float(index);
	int from[3], to[3];
	Titan_ShimmerStop(set, index, from);
	Titan_ShimmerStop(set, index + 1, to);
	for (int i = 0; i < 3; i++)
	{
		rgb[i] = RoundToNearest(float(from[i]) + float(to[i] - from[i]) * part);
	}
}

#define TITAN_GRADIENT_NONE       0
#define TITAN_GRADIENT_SWEEP      1
#define TITAN_GRADIENT_PULSE      2
#define TITAN_GRADIENT_STOPS_MAX  8
#define TITAN_GRADIENT_STOPS_MIN  2

/**
 * Read a gradient spec ("sweep 7 9EFFEF D1FFD6 FFF8AD") into `stops` (packed
 * 0xRRGGBB), `count` and `period`. The mode, or TITAN_GRADIENT_NONE (with
 * `count` 0) for an empty or broken spec.
 */
stock int Titan_ParseGradient(const char[] spec, int stops[TITAN_GRADIENT_STOPS_MAX], int &count, float &period)
{
	count = 0;
	period = TITAN_SHIMMER_PERIOD;
	char parts[TITAN_GRADIENT_STOPS_MAX + 3][16];
	int n = ExplodeString(spec, " ", parts, sizeof(parts), sizeof(parts[]));
	if (n < 2 + TITAN_GRADIENT_STOPS_MIN || n > 2 + TITAN_GRADIENT_STOPS_MAX)
	{
		return TITAN_GRADIENT_NONE;
	}
	int mode = TITAN_GRADIENT_NONE;
	if (StrEqual(parts[0], "sweep"))
	{
		mode = TITAN_GRADIENT_SWEEP;
	}
	else if (StrEqual(parts[0], "pulse"))
	{
		mode = TITAN_GRADIENT_PULSE;
	}
	float seconds = StringToFloat(parts[1]);
	if (mode == TITAN_GRADIENT_NONE || seconds <= 0.0)
	{
		return TITAN_GRADIENT_NONE;
	}
	for (int i = 2; i < n; i++)
	{
		int value;
		if (strlen(parts[i]) != 6 || StringToIntEx(parts[i], value, 16) != 6)
		{
			count = 0;
			return TITAN_GRADIENT_NONE;
		}
		stops[count++] = value;
	}
	period = seconds;
	return mode;
}

/**
 * The colour of a gradient at `time` seconds, `centre` (0 left .. 1 right)
 * across the word: a sweep's right edge shows what its left edge showed half
 * a period before, so the colours move left to right; a pulse is one colour
 * across the word. A smooth blend between neighbouring stops, looping.
 */
stock void Titan_GradientColor(int mode, const int[] stops, int count, float period, float time, float centre, int rgb[3])
{
	if (count <= 0)
	{
		rgb[0] = rgb[1] = rgb[2] = 255;
		return;
	}
	if (period <= 0.0)
	{
		period = TITAN_SHIMMER_PERIOD;
	}
	float spread = mode == TITAN_GRADIENT_SWEEP ? period * 0.5 : 0.0;
	float loops = (time - centre * spread) / period;
	float pos = (loops - float(RoundToFloor(loops))) * float(count);
	int index = RoundToFloor(pos);
	float part = pos - float(index);
	index %= count;
	int from = stops[index];
	int to = stops[(index + 1) % count];
	for (int i = 0; i < 3; i++)
	{
		int shift = 16 - 8 * i;
		int a = (from >> shift) & 0xFF;
		int b = (to >> shift) & 0xFF;
		rgb[i] = RoundToNearest(float(a) + float(b - a) * part);
	}
}

/**
 * The colour at `pos` (0 .. 1) of a gradient laid once across still text,
 * such as a chat line (#1357): no time and no loop, so the first letter takes
 * the first stop, the last letter the last stop and the letters between blend
 * through the others. A pulse reads the same way (a team paint runs RED to
 * BLU across the word).
 */
stock void Titan_GradientAt(const int[] stops, int count, float pos, int rgb[3])
{
	if (count <= 0)
	{
		rgb[0] = rgb[1] = rgb[2] = 255;
		return;
	}
	if (pos < 0.0)
	{
		pos = 0.0;
	}
	else if (pos > 1.0)
	{
		pos = 1.0;
	}
	float at = pos * float(count - 1);
	int index = RoundToFloor(at);
	if (index >= count - 1)
	{
		index = count - 1;
	}
	float part = at - float(index);
	int from = stops[index];
	int to = stops[index + 1 < count ? index + 1 : index];
	for (int i = 0; i < 3; i++)
	{
		int shift = 16 - 8 * i;
		int a = (from >> shift) & 0xFF;
		int b = (to >> shift) & 0xFF;
		rgb[i] = RoundToNearest(float(a) + float(b - a) * part);
	}
}

/** The Titan+ set as a gradient (TITAN_SHIMMER_PLUS, swept in 7 s), for an API that sends no spec. */
stock int Titan_PlusGradient(int stops[TITAN_GRADIENT_STOPS_MAX], int &count, float &period)
{
	int rgb[3];
	for (int i = 0; i < TITAN_SHIMMER_STOPS; i++)
	{
		Titan_ShimmerStop(TITAN_SHIMMER_PLUS, i, rgb);
		stops[i] = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
	}
	count = TITAN_SHIMMER_STOPS;
	period = TITAN_SHIMMER_PERIOD;
	return TITAN_GRADIENT_SWEEP;
}

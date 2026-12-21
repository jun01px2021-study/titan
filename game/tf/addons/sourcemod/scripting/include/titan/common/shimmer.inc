// The animated gradient shimmer for in-game text (#1256): one helper with
// colour sets, so every shimmering text uses the same code. The caller asks
// for the colour at a time (game time) and sends it to its text, for example
// a point_worldtext (worldtext.inc) a few times a second. Pure: no game state.
// - TITAN_SHIMMER_PLUS: the Titan+ gradient (#1159), the same seven stops as
//   the site's --titan-accent token (packages/ui/src/styles/titan-accent.css),
//   in the same order, looping back to the first. All of them read on black
//   well above 4.5:1.
// - TITAN_SHIMMER_RAINBOW: the old 2026 rainbow band.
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

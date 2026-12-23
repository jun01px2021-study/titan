// titan-seasonal: the pure part of the snow (titantf/titan#1326): which boxes
// it falls in and when it turns itself off. Included before weather.sp, and by
// tests/test-titan-seasonal.sp. Needs <sourcemod> first.
//
// The numbers of the client come from Valve's public source (c_effects.cpp).

#define SNOWBOX_TYPE         3        // func_precipitation "snowfall": the only type with a limit on its flakes
#define SNOWBOX_FLAKES       500      // the client stops at this many (r_SnowParticles), however many boxes there are
#define SNOWBOX_CLIENT_LIST  32       // boxes the client looks at (MAX_SNOW_LIST)
#define SNOWBOX_MAX          24       // boxes we make, each one entity
#define SNOWBOX_CELL         128.0    // the grid open ground is found on
#define SNOWBOX_GRID         96       // most cells along one side of the grid
#define SNOWBOX_SPAN         16       // most cells along one side of a box
#define SNOWBOX_SIDE         2048.0   // the longest side of a box: SNOWBOX_SPAN cells
#define SNOWBOX_HEIGHT       1536.0   // the client only makes flakes within 1024 units of the player
#define SNOWBOX_HEIGHT_MIN   128.0
#define SNOWBOX_STEP         64.0     // ground in one box is this level, so no room under it gets snow
#define SNOWBOX_CELLS_MIN    16       // smaller spots are not worth an entity
#define SNOWBOX_CLOSED       -99999.0 // a corner or cell without open sky

#define SNOWWATCH_SECONDS    60       // two drops this close together turn the snow off

/** The place of a corner or a cell in its list. */
int SnowBox_At(int x, int y)
{
	return x * (SNOWBOX_GRID + 1) + y;
}

/**
 * The ground of a cell, from the ground under its four corners: the lowest one,
 * or SNOWBOX_CLOSED when a corner is under a roof or the ground is not level.
 */
float SnowBox_Cell(float a, float b, float c, float d)
{
	float corners[4];
	corners[0] = a;
	corners[1] = b;
	corners[2] = c;
	corners[3] = d;
	float low = a, high = a;
	for (int i = 0; i < 4; i++)
	{
		if (corners[i] == SNOWBOX_CLOSED)
		{
			return SNOWBOX_CLOSED;
		}
		low = corners[i] < low ? corners[i] : low;
		high = corners[i] > high ? corners[i] : high;
	}
	return high - low > SNOWBOX_STEP ? SNOWBOX_CLOSED : low;
}

/** How many cells from (x, y) on, `stepX` and `stepY` further each time, are open and level with `ground`. */
static int SnowBox_Run(const float[] cells, int x, int y, int stepX, int stepY, int most, float ground)
{
	int at = SnowBox_At(x, y), step = SnowBox_At(stepX, stepY), run = 0;
	while (run < most)
	{
		float cell = cells[at];
		if (cell == SNOWBOX_CLOSED || cell - ground > SNOWBOX_STEP || ground - cell > SNOWBOX_STEP)
		{
			break;
		}
		run++;
		at += step;
	}
	return run;
}

/**
 * The biggest rectangle of open, level cells that is left, at most SNOWBOX_SPAN
 * cells a side. Takes its cells off the list, so boxes never overlap. Returns
 * how many cells it has, 0 when nothing worth a box is left.
 */
int SnowBox_Take(float[] cells, int wide, int tall, int &boxX, int &boxY, int &boxWide, int &boxTall, float &ground)
{
	int best = 0;
	for (int x = 0; x < wide; x++)
	{
		for (int y = 0; y < tall; y++)
		{
			float start = cells[SnowBox_At(x, y)];
			if (start == SNOWBOX_CLOSED)
			{
				continue;
			}
			int most = SnowBox_Run(cells, x, y, 0, 1, tall - y < SNOWBOX_SPAN ? tall - y : SNOWBOX_SPAN, start);
			int widest = SnowBox_Run(cells, x, y, 1, 0, wide - x < SNOWBOX_SPAN ? wide - x : SNOWBOX_SPAN, start);
			for (int w = 1; w <= widest; w++)
			{
				most = SnowBox_Run(cells, x + w - 1, y, 0, 1, most, start);
				if (widest * most <= best)
				{
					break; // nothing from here can be bigger
				}
				if (w * most > best)
				{
					best = w * most;
					boxX = x;
					boxY = y;
					boxWide = w;
					boxTall = most;
				}
			}
		}
	}
	if (best < SNOWBOX_CELLS_MIN)
	{
		return 0;
	}
	ground = cells[SnowBox_At(boxX, boxY)];
	for (int x = boxX; x < boxX + boxWide; x++)
	{
		for (int y = boxY; y < boxY + boxTall; y++)
		{
			float cell = cells[SnowBox_At(x, y)];
			ground = cell < ground ? cell : ground;
			cells[SnowBox_At(x, y)] = SNOWBOX_CLOSED;
		}
	}
	return best;
}

/** The last check before an entity is made: only the limited type, only a real box, never the size of a map. */
bool SnowBox_Allowed(int type, int made, const float mins[3], const float maxs[3])
{
	if (type != SNOWBOX_TYPE || made < 0 || made >= SNOWBOX_MAX)
	{
		return false;
	}
	for (int axis = 0; axis < 2; axis++)
	{
		float side = maxs[axis] - mins[axis];
		if (side < SNOWBOX_CELL || side > SNOWBOX_SIDE)
		{
			return false;
		}
	}
	float height = maxs[2] - mins[2];
	return height >= SNOWBOX_HEIGHT_MIN && height <= SNOWBOX_HEIGHT;
}

/** May it snow with titan_weather_snowfall on `setting`: 1 is every map but Mann vs. Machine, 2 those too (they come last in the trial). */
bool Snowfall_ForMap(int setting, bool mvm)
{
	return setting >= (mvm ? 2 : 1);
}

/** The player's game stopped answering (a crash looks like this), and they did not just leave. */
bool SnowWatch_IsDrop(const char[] reason)
{
	return StrContains(reason, "timed out", false) != -1 || StrContains(reason, "overflow", false) != -1;
}

/** A player dropped at `now` (seconds): true when another one did within SNOWWATCH_SECONDS. `last` is 0 before the first. */
bool SnowWatch_Group(int &last, int now)
{
	bool group = last > 0 && now - last <= SNOWWATCH_SECONDS;
	last = now;
	return group;
}

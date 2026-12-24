// titan-seasonal: the pure part of the far snow (titantf/titan#1326,
// weather_snow_far.sp): over which ground it falls, how far off and how big, and
// how many flakes one player gets. Included after snowfall_pure.sp, and by
// tests/test-titan-seasonal.sp.
//
// A flake never lands under a roof: every place it can drift to is open ground.

#define SNOWFAR_TILE       4        // one spot for every this many cells of the grid, both ways
#define SNOWFAR_SPOTS      576      // (SNOWBOX_GRID / SNOWFAR_TILE) squared
#define SNOWFAR_WIDE       5        // cells a spot reaches from its middle, at the most
#define SNOWFAR_STEP       256.0    // its ground is this level: slopes count, cliffs do not
#define SNOWFAR_GAP        16.0     // it starts this far under the sky
#define SNOWFAR_HIGH       1536.0   // ... and at most this far over the ground
#define SNOWFAR_LOW        256.0    // under a lower sky it is not worth it
#define SNOWFAR_SEEN       0.9      // the last tenth of the fall cannot be seen: the client fades each flake in and out
#define SNOWFAR_SPEED      160.0    // units a second: further off it looks as slow as the near flakes

#define SNOWFAR_SLOTS      4        // spots a player has at once, one on each side of them
#define SNOWFAR_FLAKES     48       // flakes of one spot, at the most
#define SNOWFAR_SKY_FLAKES 48       // ... and of the snowfall in the 3D skybox
#define SNOWFAR_ALL        400      // near and far together never more than this a player

#define SNOWFAR_NEAREST    450.0    // a new spot has no flake closer than this
#define SNOWFAR_BEST       1100.0
#define SNOWFAR_FURTHEST   2000.0
#define SNOWFAR_GONE       2600.0   // a spot this far off goes to a better place
#define SNOWFAR_LOOKS      0.0024   // size for each unit of distance: what a near flake looks like
#define SNOWFAR_LUMP       0.0047   // as big as the closest near flake looks (SNOWFLAKE_SIZE at SNOWFLAKE_CLEAR)
#define SNOWFAR_SIZE_MAX   4.0

// In the 3D skybox, in units of that room.
#define SNOWFAR_SKY_REACH  240.0    // flakes this far from where the player looks from, at the most
#define SNOWFAR_SKY_TIGHT  96.0     // a room with less than this free has none
#define SNOWFAR_SKY_UP     120.0
#define SNOWFAR_SKY_SPEED  20.0

/** One spot of far snow: a square of open ground with its flakes. */
enum struct SnowSpot
{
	float x;
	float y;
	float start;  // the height the flakes start at
	float fall;   // units, then a flake is gone
	float half;   // no flake is further than this from the middle, along x or y
	float over;   // how far over the ground they start
	int flakes;
}

/** All corners `reach` cells from (x, y) are open; widens `low` and `high` of the ground, lowers `roof`. */
static bool SnowFar_Ring(const float[] ground, const float[] sky, int x, int y, int reach, float &low, float &high, float &roof)
{
	for (int i = -reach; i <= reach; i++)
	{
		for (int j = -reach; j <= reach; j += i == -reach || i == reach || reach == 0 ? 1 : reach * 2)
		{
			int at = SnowBox_At(x + i, y + j);
			if (ground[at] == SNOWBOX_CLOSED)
			{
				return false;
			}
			low = ground[at] < low ? ground[at] : low;
			high = ground[at] > high ? ground[at] : high;
			roof = sky[at] < roof ? sky[at] : roof;
		}
	}
	return true;
}

/**
 * The widest spot around corner (x, y) of a grid of `columns` x `rows` cells:
 * open sky over every corner, down to the highest ground in it, so no flake
 * goes through a floor. False when there is no room for one.
 */
bool SnowFar_Spot(const float[] ground, const float[] sky, int x, int y, int columns, int rows, SnowSpot spot)
{
	int at = SnowBox_At(x, y), wide = 0;
	if (x > columns || y > rows || ground[at] == SNOWBOX_CLOSED)
	{
		return false;
	}
	float low = ground[at], high = ground[at], roof = sky[at];
	for (int reach = 1; reach <= SNOWFAR_WIDE; reach++)
	{
		float ringLow = low, ringHigh = high, ringRoof = roof;
		if (x < reach || y < reach || x + reach > columns || y + reach > rows
			|| !SnowFar_Ring(ground, sky, x, y, reach, ringLow, ringHigh, ringRoof)
			|| ringHigh - ringLow > SNOWFAR_STEP || ringRoof - SNOWFAR_GAP - ringHigh < SNOWFAR_LOW)
		{
			break;
		}
		low = ringLow;
		high = ringHigh;
		roof = ringRoof;
		wide = reach;
	}
	if (wide == 0)
	{
		return false;
	}
	spot.over = roof - SNOWFAR_GAP - high;
	spot.over = spot.over > SNOWFAR_HIGH ? SNOWFAR_HIGH : spot.over;
	spot.start = high + spot.over;
	spot.fall = spot.over / SNOWFAR_SEEN;
	spot.half = float(wide) * SNOWBOX_CELL;
	spot.flakes = wide * 16 < SNOWFAR_FLAKES ? wide * 16 : SNOWFAR_FLAKES; // a narrow yard gets fewer
	return true;
}

/** How far the eyes at `eye` are from the closest flake a spot can have (seen from above). */
float SnowFar_Edge(SnowSpot spot, const float eye[3])
{
	float x = FloatAbs(eye[0] - spot.x) - spot.half, y = FloatAbs(eye[1] - spot.y) - spot.half;
	x = x > 0.0 ? x : 0.0;
	y = y > 0.0 ? y : 0.0;
	return SquareRoot(x * x + y * y);
}

/** The size of flakes that far off, so they look as small as the near ones. */
float SnowFar_Size(float edge)
{
	float size = edge * SNOWFAR_LOOKS;
	return size > SNOWFAR_SIZE_MAX ? SNOWFAR_SIZE_MAX : size;
}

/** Flakes of `size` with the closest at `edge` still look right: no lumps, and not out of sight. */
bool SnowFar_Fits(float size, float edge)
{
	return size <= edge * SNOWFAR_LUMP && edge <= SNOWFAR_GONE;
}

/** The side of the player a spot is on: 0 to SNOWFAR_SLOTS - 1. */
int SnowFar_Side(SnowSpot spot, const float eye[3])
{
	return (spot.x > eye[0] ? 1 : 0) + (spot.y > eye[1] ? 2 : 0);
}

/** How good a spot is for eyes at `eye`: lower is better, below 0 is not at all. */
float SnowFar_Score(SnowSpot spot, const float eye[3])
{
	float edge = SnowFar_Edge(spot, eye);
	if (edge < SNOWFAR_NEAREST || edge > SNOWFAR_FURTHEST)
	{
		return -1.0;
	}
	return FloatAbs(edge - SNOWFAR_BEST) + float(SNOWFAR_FLAKES - spot.flakes) * 20.0;
}

/** Flakes a second so that no more than `flakes` are in the air. */
float SnowFar_Rate(int flakes, float speed, float fall)
{
	return float(flakes - 1) * speed / fall;
}

/** The most flakes one player has: around them, far off and in the 3D skybox. */
int SnowFar_Most()
{
	return SNOWFLAKE_MAX + SNOWFAR_SLOTS * SNOWFAR_FLAKES + SNOWFAR_SKY_FLAKES;
}

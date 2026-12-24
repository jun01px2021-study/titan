// Tests of the far snow (titan-seasonal/snowfar_pure.sp, titantf/titan#1326):
// the limit of flakes a player, no snow under a roof, and flakes that look as
// small as the near ones. Part of test-titan-seasonal.sp, which includes it.

static float s_flFarGround[(SNOWBOX_GRID + 1) * (SNOWBOX_GRID + 1)];
static float s_flFarSky[(SNOWBOX_GRID + 1) * (SNOWBOX_GRID + 1)];

void SnowFar_RunTests()
{
	Tests_Run("Far snow limits", Test_FarLimits);
	Tests_Run("Far snow open yard", Test_FarYard);
	Tests_Run("Far snow and roofs", Test_FarRoofs);
	Tests_Run("Far snow on slopes", Test_FarSlopes);
	Tests_Run("Far snow under a low sky", Test_FarLowSky);
	Tests_Run("Far snow size", Test_FarSize);
	Tests_Run("Far snow around a player", Test_FarSides);
}

static void OpenYard(float ground, float sky)
{
	for (int i = 0; i < sizeof(s_flFarGround); i++)
	{
		s_flFarGround[i] = ground;
		s_flFarSky[i] = sky;
	}
}

void Test_FarLimits()
{
	AssertTrue("near and far together", SnowFar_Most() <= SNOWFAR_ALL);
	AssertTrue("no more than the trial had", SNOWFAR_ALL <= 400);
	int tiles = SNOWBOX_GRID / SNOWFAR_TILE;
	AssertTrue("every spot of the biggest map fits", tiles * tiles <= SNOWFAR_SPOTS);
	AssertTrue("a spot stays inside the grid", SNOWFAR_TILE / 2 >= 1);
	for (float fall = SNOWFAR_LOW; fall <= SNOWFAR_HIGH * 1.2; fall += 64.0)
	{
		float alive = SnowFar_Rate(SNOWFAR_FLAKES, SNOWFAR_SPEED, fall) * fall / SNOWFAR_SPEED;
		AssertTrue("flakes in the air", alive <= float(SNOWFAR_FLAKES) - 0.99 && alive >= float(SNOWFAR_FLAKES) - 1.01);
	}
}

void Test_FarYard()
{
	SnowSpot spot;
	OpenYard(64.0, 1280.0);
	AssertTrue("open ground", SnowFar_Spot(s_flFarGround, s_flFarSky, 10, 10, 40, 40, spot));
	AssertTrue("as wide as it gets", spot.half == float(SNOWFAR_WIDE) * SNOWBOX_CELL);
	AssertTrue("starts under the sky", spot.start == 1280.0 - SNOWFAR_GAP);
	AssertTrue("falls to the ground while it is seen", FloatAbs(spot.start - spot.fall * SNOWFAR_SEEN - 64.0) < 0.5);
	AssertEq("all of its flakes", spot.flakes, SNOWFAR_FLAKES);
	AssertTrue("at the edge of the grid", SnowFar_Spot(s_flFarGround, s_flFarSky, 2, 10, 40, 40, spot));
	AssertTrue("... it stays inside", spot.half == 2.0 * SNOWBOX_CELL);
	AssertEq("... with fewer flakes", spot.flakes, 32);
	AssertFalse("off the grid", SnowFar_Spot(s_flFarGround, s_flFarSky, 42, 10, 40, 40, spot));
	OpenYard(0.0, 16384.0);
	AssertTrue("no sky brush at all", SnowFar_Spot(s_flFarGround, s_flFarSky, 10, 10, 40, 40, spot));
	AssertTrue("not from the top of the world", spot.start == SNOWFAR_HIGH);
}

void Test_FarRoofs()
{
	SnowSpot spot;
	// A roof over every corner the spot could reach, one at a time: it always stays clear of it.
	for (int i = -SNOWFAR_WIDE; i <= SNOWFAR_WIDE; i++)
	{
		for (int j = -SNOWFAR_WIDE; j <= SNOWFAR_WIDE; j++)
		{
			OpenYard(0.0, 1024.0);
			s_flFarGround[SnowBox_At(20 + i, 20 + j)] = SNOWBOX_CLOSED;
			int away = i < 0 ? -i : i, side = j < 0 ? -j : j;
			away = side > away ? side : away;
			bool open = SnowFar_Spot(s_flFarGround, s_flFarSky, 20, 20, 40, 40, spot);
			AssertEq("room for one", open, away > 1);
			AssertTrue("stops before the roof", !open || spot.half == float(away - 1) * SNOWBOX_CELL);
		}
	}
}

void Test_FarSlopes()
{
	SnowSpot spot;
	OpenYard(0.0, 1280.0);
	for (int x = 0; x <= 40; x++)
	{
		for (int y = 0; y <= 40; y++)
		{
			s_flFarGround[SnowBox_At(x, y)] = float(x) * 40.0; // too steep for a box: 40 a cell, and it goes on
		}
	}
	AssertTrue("a slope", SnowFar_Spot(s_flFarGround, s_flFarSky, 10, 10, 40, 40, spot));
	AssertTrue("as wide as its step allows", spot.half == 3.0 * SNOWBOX_CELL);
	AssertTrue("down to its highest ground, never through it", FloatAbs(spot.start - spot.over - 13.0 * 40.0) < 0.5);
	OpenYard(0.0, 1280.0);
	for (int y = 0; y <= 40; y++)
	{
		s_flFarGround[SnowBox_At(13, y)] = 600.0; // the top of a house
	}
	AssertTrue("next to a house", SnowFar_Spot(s_flFarGround, s_flFarSky, 10, 10, 40, 40, spot));
	AssertTrue("... not over it", spot.half == 2.0 * SNOWBOX_CELL);
}

void Test_FarLowSky()
{
	SnowSpot spot;
	OpenYard(0.0, SNOWFAR_LOW);
	AssertFalse("too low", SnowFar_Spot(s_flFarGround, s_flFarSky, 10, 10, 40, 40, spot));
	OpenYard(0.0, 1280.0);
	s_flFarSky[SnowBox_At(12, 10)] = 800.0;
	AssertTrue("lower on one side", SnowFar_Spot(s_flFarGround, s_flFarSky, 10, 10, 40, 40, spot));
	AssertTrue("starts under the lowest sky", spot.start == 800.0 - SNOWFAR_GAP);
}

static void SpotAt(SnowSpot spot, float x, float y, float half, int flakes)
{
	spot.x = x;
	spot.y = y;
	spot.half = half;
	spot.flakes = flakes;
}

void Test_FarSize()
{
	float near = SNOWFLAKE_SIZE / SNOWFLAKE_CLEAR; // how big the closest near flake looks
	AssertTrue("the limit is the near snow's", SNOWFAR_LUMP <= near + 0.0001);
	for (float edge = SNOWFAR_NEAREST; edge <= SNOWFAR_FURTHEST; edge += 50.0)
	{
		float size = SnowFar_Size(edge);
		AssertTrue("never a lump", size / edge <= near);
		AssertTrue("big enough to see", size >= 1.0 && size <= SNOWFAR_SIZE_MAX);
		AssertTrue("a new spot stays", SnowFar_Fits(size, edge));
		AssertTrue("... for a few steps closer", SnowFar_Fits(size, edge * 0.6));
		AssertFalse("... and goes before it is close", SnowFar_Fits(size, edge * 0.4 < 850.0 ? edge * 0.4 : 850.0));
	}
	AssertFalse("inside a spot", SnowFar_Fits(1.0, 0.0));
	AssertFalse("left far behind", SnowFar_Fits(SNOWFAR_SIZE_MAX, SNOWFAR_GONE + 1.0));
}

void Test_FarSides()
{
	SnowSpot spot;
	float eye[3];
	SpotAt(spot, 1500.0, 100.0, 640.0, SNOWFAR_FLAKES);
	AssertTrue("to its closest flake", FloatAbs(SnowFar_Edge(spot, eye) - 860.0) < 0.1);
	AssertEq("one side", SnowFar_Side(spot, eye), 3);
	float good = SnowFar_Score(spot, eye);
	AssertTrue("good", good >= 0.0);
	SpotAt(spot, 1500.0, 100.0, 640.0, 16);
	AssertTrue("a fuller one is better", SnowFar_Score(spot, eye) > good);
	SpotAt(spot, -900.0, -900.0, 640.0, SNOWFAR_FLAKES);
	AssertEq("the other side", SnowFar_Side(spot, eye), 0);
	AssertTrue("too close", SnowFar_Score(spot, eye) < 0.0);
	SpotAt(spot, 5000.0, 0.0, 640.0, SNOWFAR_FLAKES);
	AssertTrue("too far", SnowFar_Score(spot, eye) < 0.0);
	eye[0] = 4800.0;
	AssertTrue("standing in it", SnowFar_Edge(spot, eye) == 0.0 && SnowFar_Score(spot, eye) < 0.0);
}

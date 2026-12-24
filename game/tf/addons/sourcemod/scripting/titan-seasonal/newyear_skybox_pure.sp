// titan-seasonal: the pure part of where the fireworks' bursts go
// (titantf/titan#1768): in the 3D skybox (newyear_skybox.sp), around the
// players and, on maps without a 3D skybox, as big balls over their heads
// (newyear_near.sp). Included by titan-seasonal.sp and by
// tests/test-titan-seasonal.sp (`bun run game:test:sm`). Needs
// newyear_show_pure.sp first.
//
// The 3D skybox is a small room off the map with a sky_camera in it. The game
// draws it behind the map, seen from the camera's spot plus the player's own
// place divided by the scale (16 on nearly every map), so what is in there
// looks scale times as big and as far off. How big a burst looks goes only by
// its distance from that spot inside the room.

#define NY_SKY_SCALE     16.0   // when the map does not say
#define NY_SKY_NEAREST   160.0  // room units: no burst closer to where a player looks from
#define NY_SKY_NEAR      260.0  // and where they start when the room is big enough
#define NY_SKY_FAR       800.0  // so that one still fills a good part of the view
#define NY_SKY_WALL      96.0   // off the room's walls, floor and models
#define NY_SKY_CLIMB     360.0  // the climb of a flare in there

#define NY_MAX_POINTS    64     // objectives and spawns that mark a map's play area
#define NY_POINT_ASIDE   8192.0 // further than this from the middle one it belongs to a room off the map
#define NY_POINT_BELOW   4096.0 // or above or below it
#define NY_AREA_LEAST    3072.0 // units along each side in which a shell may go up

#define NY_NEAR_NEAREST  180.0  // around a player, in a tight room only
#define NY_NEAR_LOW      250.0
#define NY_NEAR_FAR      700.0

#define NY_BALL_LOW      600.0  // over a player's eyes, on a map without a 3D skybox
#define NY_BALL_HIGH     1200.0
#define NY_BALL_NEAREST  500.0  // under a lower roof it is a small one near the player instead
#define NY_BALL_POINTS   8
#define NY_BALL_RADIUS   240.0
#define NY_BALL_COUNTS   3      // a ball stands for this many of the big ones in the sky: it is close and has a ring of its own

#define NY_FOUNTAIN_ON   20     // ticks a fountain on the ground sprays, every other one
#define NY_ROOM_FOUNTAIN 95     // percent of a stage's share they may fill
#define NY_ROOM_BALL     30     // and the small bursts round a big ball

/** This shell goes up in the 3D skybox, on a map that has one; every fourth from the ground. */
bool NY_IsSkyShell(int number)
{
	return number % 4 != 3;
}

/**
 * Leaves out the points in a room far off the map, such as the spawns of a
 * waiting room under it (koth_viaduct): with those the middle of the map lies
 * in the void. The others move up in `points`; returns how many they are.
 */
int NY_KeepNear(float points[NY_MAX_POINTS][3], int count)
{
	if (count < 3)
	{
		return count;
	}
	float middle[3], sorted[NY_MAX_POINTS];
	for (int axis = 0; axis < 3; axis++)
	{
		for (int i = 0; i < count; i++)
		{
			sorted[i] = points[i][axis];
		}
		SortFloats(sorted, count);
		middle[axis] = sorted[count / 2];
	}
	int kept = 0;
	for (int i = 0; i < count; i++)
	{
		if (FloatAbs(points[i][0] - middle[0]) <= NY_POINT_ASIDE && FloatAbs(points[i][1] - middle[1]) <= NY_POINT_ASIDE
			&& FloatAbs(points[i][2] - middle[2]) <= NY_POINT_BELOW)
		{
			points[kept] = points[i];
			kept++;
		}
	}
	return kept > 0 ? kept : count;
}

/** Widens `low` to `high` round its middle to NY_AREA_LEAST: the points of a long map may lie in one line. */
void NY_Widen(float &low, float &high)
{
	float more = (NY_AREA_LEAST - (high - low)) * 0.5;
	if (more > 0.0)
	{
		low -= more;
		high += more;
	}
}

/** From where in the skybox room a player with their eyes at `eye` sees it. */
void NY_RoomEye(const float cam[3], float scale, const float eye[3], float out[3])
{
	for (int axis = 0; axis < 3; axis++)
	{
		out[axis] = cam[axis] + eye[axis] / scale;
	}
}

/** The direction in which a player sees `spot` of the skybox room. */
void NY_RoomSight(const float cam[3], float scale, const float eye[3], const float spot[3], float dir[3])
{
	for (int axis = 0; axis < 3; axis++)
	{
		dir[axis] = spot[axis] - cam[axis] - eye[axis] / scale;
	}
	NormalizeVector(dir, dir);
}

/** How far off a burst in the room goes when `room` units are free that way, `away` 0 to 1; 0.0 when that is too near. */
float NY_SkyReach(float room, float away)
{
	float reach = NY_SKY_NEAR + (NY_SKY_FAR - NY_SKY_NEAR) * away;
	if (reach > room - NY_SKY_WALL)
	{
		reach = room - NY_SKY_WALL;
	}
	return reach < NY_SKY_NEAREST ? 0.0 : reach;
}

/** Where spark number `n` around a player goes: at eye level and a little over it, on every side, most of them in view, none on the crosshair. */
void NY_NearAim(int n, float &up, float &aside, float &away)
{
	static const float ups[] = { 6.0, 18.0, 10.0, 24.0, 14.0 };
	static const float asides[] = { -32.0, 44.0, -70.0, 26.0, 130.0, -48.0, 34.0, -110.0, 60.0, -24.0, 175.0 };
	static const float aways[] = { 0.5, 0.9, 0.2, 0.7 };
	up = ups[n % sizeof(ups)];
	aside = asides[n % sizeof(asides)];
	away = aways[n % sizeof(aways)];
}

/** Where big ball number `n` over a player goes; `height` over their eyes. */
void NY_BallAim(int n, float &up, float &aside, float &height)
{
	static const float ups[] = { 36.0, 46.0, 40.0, 56.0, 38.0 };
	static const float asides[] = { -24.0, 30.0, 4.0, -48.0, 50.0, -10.0, 18.0 };
	static const float heights[] = { 0.4, 0.9, 0.1, 0.6 };
	up = ups[n % sizeof(ups)];
	aside = asides[n % sizeof(asides)];
	height = NY_BALL_LOW + (NY_BALL_HIGH - NY_BALL_LOW) * heights[n % sizeof(heights)];
}

/** Point `i` on a ball of `radius` round `middle`, turned by `turn` degrees. */
void NY_BallPoint(int i, const float middle[3], float radius, float turn, float out[3])
{
	bool top = i % 2 == 0;
	float side = DegToRad(turn + float(i) * 360.0 / float(NY_BALL_POINTS));
	float flat = radius * (top ? 0.7 : 0.9);
	out[0] = middle[0] + Cosine(side) * flat;
	out[1] = middle[1] + Sine(side) * flat;
	out[2] = middle[2] + radius * (top ? 0.7 : -0.4);
}

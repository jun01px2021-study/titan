// titan-seasonal: where the sky is on this map, for the New Year sky clock and
// shells (newyear.sp, newyear_show.sp, titantf/titan#1243) and the Christmas
// words (christmas.sp, titantf/titan#1611), and where the snow may fall
// (snowfall.sp, titantf/titan#1326).
//
// The sky test reads the surface flags (SURF_SKY / SURF_SKY2D) that vbsp sets
// on every sky brush (never one material name such as "TOOLS/TOOLSSKYBOX").
//
// The play area is measured from the map's spawn points, control points and
// flags, never from the world bounds or the sky_camera: both include the 3D
// skybox room, which sits far off to one side of the map. That room is where the
// big fireworks go off, as the old MvM ones did: the game draws it enlarged
// behind the map (newyear_skybox.sp, #1768).

#define SKY_UP          16384.0
#define SKY_MIN_ROOM    256.0   // the sky clock needs this much air above the ground
#define SKY_CLOCK_MIN   160.0   // the smallest sky clock text worth putting up
#define SKY_CLOCK_MAX   2048.0  // and the biggest (maps open up to the top of the world)
#define SKY_CLOCK_GAP   48.0    // kept free under the sky
#define SKY_PROBES      8       // spots along each side of the play area looked at when its points are all under roofs
#define SKY_PROBE_LEVELS 4      // at each, SKY_PROBE_STEP apart from the ground up
#define SKY_PROBE_STEP  320.0
#define SKY_PROBE_ROOM  640.0   // sky this high over the ground, or it is only a gap
#define SKY_CHAR_WIDTH  0.6     // a TF2 Build character is about this wide per text size

static bool s_bSkyMeasured;
static bool s_bSkyClock;          // there is room for the sky clock on this map
static float s_flSkyMins[3];
static float s_flSkyMaxs[3];
static float s_flShellMins[3];    // where a shell may go up: the play area, wider where it is narrow
static float s_flShellMaxs[3];
static float s_flSkyGround;       // the average height of the play area's points
static float s_flSkyCeiling;      // the lowest sky over the play area
static float s_flSkyClockPos[3];
static float s_flSkyClockSize;   // the biggest text the sky over the clock leaves room for
static float s_flSkyExtent;      // the longer side of the play area
static int s_iSkyOutdoor;        // points of the play area under open sky
static int s_iSkyOpen;           // where none is: other spots between them that are

/** The entities that mark the play area; the objectives first, so a map with many spawn points still counts them. */
static const char g_sSkyPointClasses[][] =
{
	"team_control_point",
	"item_teamflag",
	"mapobj_cart_dispenser",
	"info_player_teamspawn"
};

void Sky_OnMapStart()
{
	s_bSkyMeasured = false;
}

public bool Sky_TraceWorldOnly(int entity, int mask, any data)
{
	return entity == 0 || entity > MaxClients;
}

/**
 * What blocks the view of a firework: the world, props and doors; never a player or the
 * "no entry" sheet in a spawn door, where the confetti comes from.
 */
public bool NYFx_TraceView(int entity, int mask, any data)
{
	if (entity == 0)
	{
		return true;
	}
	if (entity <= MaxClients)
	{
		return false;
	}
	char classname[32];
	return !GetEntityClassname(entity, classname, sizeof(classname)) || !StrEqual(classname, "func_respawnroomvisualizer");
}

/** The surface of the last trace is sky. */
bool Sky_HitSky()
{
	return (TR_GetSurfaceFlags() & (SURF_SKY | SURF_SKY2D)) != 0;
}

/**
 * Open sky straight above `pos` (or nothing at all up to the top of the
 * world); players never count as a roof. `skyZ` gets the height of the sky.
 */
bool Sky_IsOpenAbove(const float pos[3], int mask, float &skyZ)
{
	float end[3];
	end = pos;
	end[2] += SKY_UP;
	TR_TraceRayFilter(pos, end, mask, RayType_EndPoint, Sky_TraceWorldOnly);
	if (TR_StartSolid())
	{
		return false;
	}
	if (!TR_DidHit())
	{
		skyZ = end[2];
		return true;
	}
	float hit[3];
	TR_GetEndPosition(hit);
	skyZ = hit[2];
	return Sky_HitSky();
}

/** Measures the play area, the sky over it and the sky clock's spot, once per map. */
static void Sky_Measure()
{
	if (s_bSkyMeasured)
	{
		return;
	}
	s_bSkyMeasured = true;
	s_bSkyClock = false;
	s_iSkyOutdoor = 0;
	s_iSkyOpen = 0;
	float points[NY_MAX_POINTS][3];
	int count = 0;
	for (int c = 0; c < sizeof(g_sSkyPointClasses); c++)
	{
		int entity = -1;
		while (count < NY_MAX_POINTS && (entity = FindEntityByClassname(entity, g_sSkyPointClasses[c])) != -1)
		{
			GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", points[count]);
			count++;
		}
	}
	if (count == 0)
	{
		GetEntPropVector(0, Prop_Send, "m_WorldMins", s_flSkyMins);
		GetEntPropVector(0, Prop_Send, "m_WorldMaxs", s_flSkyMaxs);
		s_flShellMins = s_flSkyMins;
		s_flShellMaxs = s_flSkyMaxs;
		s_flSkyGround = s_flSkyMins[2];
		s_flSkyCeiling = s_flSkyMaxs[2];
		return;
	}
	count = NY_KeepNear(points, count);
	s_flSkyMins = points[0];
	s_flSkyMaxs = points[0];
	float ground = 0.0;
	s_flSkyCeiling = SKY_UP;
	for (int i = 0; i < count; i++)
	{
		for (int axis = 0; axis < 3; axis++)
		{
			s_flSkyMins[axis] = points[i][axis] < s_flSkyMins[axis] ? points[i][axis] : s_flSkyMins[axis];
			s_flSkyMaxs[axis] = points[i][axis] > s_flSkyMaxs[axis] ? points[i][axis] : s_flSkyMaxs[axis];
		}
		ground += points[i][2];
		float start[3], skyZ;
		start = points[i];
		start[2] += 64.0;
		if (Sky_IsOpenAbove(start, MASK_SOLID_BRUSHONLY, skyZ))
		{
			s_iSkyOutdoor++;
			s_flSkyCeiling = skyZ < s_flSkyCeiling ? skyZ : s_flSkyCeiling;
		}
	}
	s_flSkyGround = ground / float(count);
	s_flShellMins = s_flSkyMins;
	s_flShellMaxs = s_flSkyMaxs;
	NY_Widen(s_flShellMins[0], s_flShellMaxs[0]);
	NY_Widen(s_flShellMins[1], s_flShellMaxs[1]);
	if (s_iSkyOutdoor == 0)
	{
		s_flSkyCeiling = s_flSkyGround;
		Sky_Probe();
		return; // the HUD shows the countdown
	}
	float extent = s_flSkyMaxs[0] - s_flSkyMins[0];
	if (s_flSkyMaxs[1] - s_flSkyMins[1] > extent)
	{
		extent = s_flSkyMaxs[1] - s_flSkyMins[1];
	}
	s_flSkyExtent = extent;
	// The clock's foot well over the roofs; the text fills all the sky above
	// it (#1301), lowered only as far as needed to leave the smallest text room.
	float z = s_flSkyGround + Sky_Clamp(extent * 0.15, 640.0, 1200.0);
	float top = s_flSkyCeiling - SKY_CLOCK_GAP;
	if (top - z < SKY_CLOCK_MIN)
	{
		z = top - SKY_CLOCK_MIN;
	}
	if (z - s_flSkyGround < SKY_MIN_ROOM)
	{
		return; // a low skybox: the HUD shows the countdown
	}
	s_flSkyClockSize = Sky_Clamp(top - z, SKY_CLOCK_MIN, SKY_CLOCK_MAX);
	// Over the middle of the play area, else over the play area point nearest to it.
	float center[3];
	center[0] = (s_flSkyMins[0] + s_flSkyMaxs[0]) * 0.5;
	center[1] = (s_flSkyMins[1] + s_flSkyMaxs[1]) * 0.5;
	center[2] = z;
	if (Sky_ClockFits(center))
	{
		s_flSkyClockPos = center;
		s_bSkyClock = true;
		return;
	}
	float best = -1.0;
	for (int i = 0; i < count; i++)
	{
		float spot[3];
		spot[0] = points[i][0];
		spot[1] = points[i][1];
		spot[2] = z;
		float distance = GetVectorDistance(spot, center);
		if ((best < 0.0 || distance < best) && Sky_ClockFits(spot))
		{
			best = distance;
			s_flSkyClockPos = spot;
			s_bSkyClock = true;
		}
	}
}

/**
 * The map's objectives and spawns are all under a roof, which is so on open
 * maps too (koth_king, ctf_2fort): looks for sky between them, for the shells.
 */
static void Sky_Probe()
{
	float ceiling = SKY_UP;
	for (int n = 0; n < SKY_PROBES * SKY_PROBES; n++)
	{
		float spot[3], skyZ;
		spot[0] = s_flShellMins[0] + (s_flShellMaxs[0] - s_flShellMins[0]) * (float(n % SKY_PROBES) + 0.5) / float(SKY_PROBES);
		spot[1] = s_flShellMins[1] + (s_flShellMaxs[1] - s_flShellMins[1]) * (float(n / SKY_PROBES) + 0.5) / float(SKY_PROBES);
		for (int level = 0; level < SKY_PROBE_LEVELS; level++)
		{
			spot[2] = s_flSkyGround + 64.0 + float(level) * SKY_PROBE_STEP;
			if (TR_PointOutsideWorld(spot) || (TR_GetPointContents(spot) & MASK_SOLID)
				|| !Sky_IsOpenAbove(spot, MASK_SOLID_BRUSHONLY, skyZ) || skyZ - s_flSkyGround < SKY_PROBE_ROOM)
			{
				continue;
			}
			s_iSkyOpen++;
			ceiling = skyZ < ceiling ? skyZ : ceiling;
			break;
		}
	}
	if (s_iSkyOpen > 0)
	{
		s_flSkyCeiling = ceiling;
	}
}

/** The sky clock fits at `pos`: in the open, open sky above with room for the text. */
static bool Sky_ClockFits(const float pos[3])
{
	float point[3];
	point = pos; // TR_PointOutsideWorld takes no const array
	if (TR_PointOutsideWorld(point) || (TR_GetPointContents(pos) & MASK_SOLID))
	{
		return false;
	}
	float skyZ;
	return Sky_IsOpenAbove(pos, MASK_SOLID_BRUSHONLY, skyZ) && skyZ - pos[2] >= s_flSkyClockSize * 0.6;
}

static float Sky_Clamp(float value, float low, float high)
{
	return value < low ? low : (value > high ? high : value);
}

/** The sky clock's spot and text size; false on maps where it has no room (indoors, low skybox). */
bool Sky_ClockSpot(float pos[3], float &size)
{
	Sky_Measure();
	pos = s_flSkyClockPos;
	size = s_flSkyClockSize;
	return s_bSkyClock;
}

/**
 * The text size for a `chars` long line on the sky clock: as tall as the sky
 * leaves room for, and no wider than the play area, so a long line stays in
 * view while a countdown number fills the sky (#1301).
 */
float Sky_ClockTextSize(int chars)
{
	Sky_Measure();
	float wide = s_flSkyExtent / (SKY_CHAR_WIDTH * float(chars > 0 ? chars : 1));
	return Sky_Clamp(wide, SKY_CLOCK_MIN, s_flSkyClockSize);
}

/** The box round the play area's points: objectives and spawns, often all of them indoors (ctf_2fort). */
void Sky_PlayArea(float mins[3], float maxs[3])
{
	Sky_Measure();
	mins = s_flSkyMins;
	maxs = s_flSkyMaxs;
}

/** The middle of the play area, at the average height of its points. */
void Sky_PlayAreaMiddle(float pos[3])
{
	Sky_Measure();
	pos[0] = (s_flSkyMins[0] + s_flSkyMaxs[0]) * 0.5;
	pos[1] = (s_flSkyMins[1] + s_flSkyMaxs[1]) * 0.5;
	pos[2] = s_flSkyGround;
}

/** One line for the log: the play area, the sky and the clock's spot. */
void Sky_Describe(char[] out, int maxlen)
{
	Sky_Measure();
	if (s_bSkyClock)
	{
		Format(out, maxlen, "sky clock at %.0f %.0f %.0f, text size up to %.0f (play area %.0f x %.0f, ground %.0f, sky %.0f)",
			s_flSkyClockPos[0], s_flSkyClockPos[1], s_flSkyClockPos[2], s_flSkyClockSize,
			s_flSkyMaxs[0] - s_flSkyMins[0], s_flSkyMaxs[1] - s_flSkyMins[1], s_flSkyGround, s_flSkyCeiling);
		return;
	}
	Format(out, maxlen, "no room for a sky clock (%d of the map's points under open sky, %d spots between them, ground %.0f, sky %.0f): HUD countdown",
		s_iSkyOutdoor, s_iSkyOpen, s_flSkyGround, s_flSkyCeiling);
}

/**
 * A spot to launch a firework from: the ground under open sky somewhere in the
 * play area. `burstZ` is the highest it may go (under the sky and the clock).
 */
bool Sky_LaunchSpot(float pos[3], float &burstZ)
{
	Sky_Measure();
	if (s_iSkyOutdoor + s_iSkyOpen == 0)
	{
		return false;
	}
	for (int attempt = 0; attempt < 8; attempt++)
	{
		float start[3], end[3];
		start[0] = GetRandomFloat(s_flShellMins[0], s_flShellMaxs[0]);
		start[1] = GetRandomFloat(s_flShellMins[1], s_flShellMaxs[1]);
		start[2] = s_flSkyCeiling - 16.0;
		if (TR_PointOutsideWorld(start))
		{
			continue;
		}
		end = start;
		end[2] = s_flSkyGround - 2048.0;
		TR_TraceRayFilter(start, end, MASK_SOLID_BRUSHONLY, RayType_EndPoint, Sky_TraceWorldOnly);
		if (TR_StartSolid() || !TR_DidHit() || Sky_HitSky())
		{
			continue;
		}
		TR_GetEndPosition(pos);
		if (TR_GetPointContents(pos) & MASK_WATER)
		{
			continue;
		}
		pos[2] += 8.0;
		float skyZ;
		if (!Sky_IsOpenAbove(pos, MASK_SOLID_BRUSHONLY, skyZ))
		{
			continue; // the floor of a tall hall, not the open ground
		}
		burstZ = s_flSkyCeiling - 64.0;
		if (s_bSkyClock && burstZ > s_flSkyClockPos[2] + s_flSkyClockSize)
		{
			burstZ = s_flSkyClockPos[2] + s_flSkyClockSize;
		}
		if (burstZ - pos[2] >= 256.0)
		{
			return true;
		}
	}
	return false;
}

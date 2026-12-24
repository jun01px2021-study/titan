// titan-seasonal: the snow (titantf/titan#1326), TF2's own snowfall in boxes
// over the open ground of the map. Included by weather.sp.
//
// What crashed games before was one func_precipitation of type 1 with the
// world model over the whole world (AttackonTeufort/AOT#94, "CUtlLinkedList
// overflow!"). Likely, not measured: its flakes have no limit, and the client
// treats an entity with the world model as a brush the size of the map. The
// particle snow after it is a suspect of titantf/titan#900 and gone too.
//
// Type 3 stops at 500 flakes for all boxes together. By Valve's client source:
// - Flakes start at random points of the box, indoors too, so a box only covers
//   ground that is level and has open sky over it.
// - The client reads the box from m_vecMins / m_vecMaxs as places in the world
//   and never adds the origin. It decides whether to draw a box by where the
//   entity's own brush model is, so each entity borrows the smallest trigger
//   of the map as its model, placed in the air in the middle of its box.
// - One manager on the client holds every box, and it goes with the first
//   entity that is removed. A round restart removes all of ours, so new ones
//   are made SNOWFALL_WAIT seconds later, when the old ones are gone everywhere.
// - A player whose eyes are in the brush model of any box gets all of their 500
//   flakes within 256 units. Anyone else gets them over the whole boxes, and
//   there a flake is one pixel: nobody could see that snow. So every player has
//   one more entity whose brush model goes where they go (snowstand.sp).
//
// Off unless titan_weather_snowfall is 1 (2 for MvM maps too), and off for good once two players
// drop within a minute (snowwatch.sp).

#define SNOWFALL_WAIT    3.0
#define SNOWFALL_MARGIN  512.0        // snow this far outside the spawns and objectives
#define SNOWFALL_DEEP    1024.0       // ... and this far over and under them
#define SNOWFALL_TOP     3072.0       // the search for the sky starts this far over that
#define SNOWFALL_DOWN    128.0        // and goes down in these steps
#define SNOWFALL_COLUMNS 3            // columns of the grid in one slice of the plan
#define SNOWFALL_SLICE   0.1          // seconds between two slices
#define SNOWFALL_KILLME  (1 << 0)     // EFL_KILLME

static ConVar s_cvSnowfall;                // titan_weather_snowfall
static bool s_bSnowfallPlanned;            // the boxes of this map are worked out
static int s_iSnowfallPlans;
static int s_iSnowfallColumn;              // the next column of the grid
static int s_iSnowfallCells[2];            // cells of the grid along both sides
static float s_flSnowfallGrid[3];          // its corner, and the lowest ground looked at
static float s_flSnowfallHigh;             // the highest ground looked at
static float s_flSnowfallSlice;            // the longest slice of the plan, in milliseconds
static int s_iSnowfallOpen;                // cells under open sky, level or not
static float s_flSnowMins[SNOWBOX_MAX][3];
static float s_flSnowMaxs[SNOWBOX_MAX][3];
static int s_iSnowRefs[SNOWBOX_MAX + MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... }; // the boxes, then the stand of each player
static int s_iSnowfallUp;                  // boxes made
static bool s_bSnowfallWanted;
static bool s_bSnowfallHooked;             // the transmit hooks are on (someone has `snow` off)
static Handle s_hSnowfallWait;             // the plan is being made, or the boxes come back after a round restart
static float s_flSnowGround[(SNOWBOX_GRID + 1) * (SNOWBOX_GRID + 1)]; // corners, then cells
static float s_flSnowSky[(SNOWBOX_GRID + 1) * (SNOWBOX_GRID + 1)];

void Snowfall_Init()
{
	s_cvSnowfall = CreateConVar("titan_weather_snowfall", "0",
		"1 = TF2's own snowfall (at most 500 flakes) over the open ground of the map, 2 = on MvM maps too (titantf/titan#1326). Goes off by itself, and stays off, when two players drop within a minute.",
		_, true, 0.0, true, 2.0);
	s_cvSnowfall.AddChangeHook(OnWeatherHolidayChanged);
}

void Snowfall_OnMapStart()
{
	s_bSnowfallPlanned = false;
	s_bSnowfallWanted = false;
	s_hSnowfallWait = null; // TIMER_FLAG_NO_MAPCHANGE
	SnowStand_OnMapStart();
	Snowfall_Forget();
}

/** The server may have this snow: the setting is on and it has not turned itself off. */
bool Snowfall_Allowed()
{
	return s_cvSnowfall != null && Snowfall_ForMap(s_cvSnowfall.IntValue, Seasonal_IsMvM()) && !SnowWatch_Blocked();
}

/** It snows on this map, or it does again in a moment (after a round restart). */
bool Snowfall_On()
{
	return s_bSnowfallWanted && (s_iSnowfallUp > 0 || s_hSnowfallWait != null);
}

/** This map has open ground for it, or nobody has looked yet. */
bool Snowfall_Possible()
{
	return Snowfall_Allowed() && (!s_bSnowfallPlanned || s_iSnowfallPlans > 0);
}

/** Boxes that are up right now. */
int Snowfall_Count()
{
	int count = 0;
	for (int i = 0; i < s_iSnowfallUp; i++)
	{
		count += Snowfall_Entity(i) != -1 ? 1 : 0;
	}
	return count;
}

/** Every box is up: false after a round restart has just taken them. */
bool Snowfall_Whole()
{
	return s_iSnowfallUp > 0 && Snowfall_Count() == s_iSnowfallUp;
}

/** The eyes at `eye` are in the snow. */
bool Snowfall_Near(const float eye[3])
{
	for (int i = 0; i < s_iSnowfallUp; i++)
	{
		if (SnowBox_Near(eye, s_flSnowMins[i], s_flSnowMaxs[i]))
		{
			return true;
		}
	}
	return false;
}

/** A place `depth` under the middle of the ground this map's plan looked at. */
void Snowfall_Under(float depth, float at[3])
{
	for (int axis = 0; axis < 2; axis++)
	{
		at[axis] = s_flSnowfallGrid[axis] + float(s_iSnowfallCells[axis]) * SNOWBOX_CELL * 0.5;
	}
	at[2] = s_flSnowfallGrid[2] - depth;
	at[2] = at[2] < -16000.0 ? -16000.0 : at[2];
}

static void Snowfall_Forget()
{
	for (int i = 0; i < sizeof(s_iSnowRefs); i++)
	{
		s_iSnowRefs[i] = INVALID_ENT_REFERENCE;
	}
	s_iSnowfallUp = 0;
	s_bSnowfallHooked = false;
}

/** The entity of a box, or of the stand SNOWBOX_MAX + client; -1 when it is not there. */
int Snowfall_Entity(int slot)
{
	int entity = EntRefToEntIndex(s_iSnowRefs[slot]);
	return entity > MaxClients && IsValidEntity(entity)
		&& !(GetEntProp(entity, Prop_Data, "m_iEFlags") & SNOWFALL_KILLME) ? entity : -1;
}

/** Turns this map's snow on or off, and puts it back after a round restart (cheap when nothing changed). */
void Snowfall_Set(bool on)
{
	bool was = s_bSnowfallWanted;
	s_bSnowfallWanted = on;
	if (!on)
	{
		delete s_hSnowfallWait;
		int gone = Snowfall_Remove();
		if (was && gone > 0)
		{
			LogMessage("Weather: snow off (%d boxes removed)", gone);
		}
		return;
	}
	if (s_hSnowfallWait != null || (s_iSnowfallUp > 0 && Snowfall_Count() == s_iSnowfallUp))
	{
		return;
	}
	if (s_iSnowfallUp > 0) // a round restart took them
	{
		Snowfall_Remove();
		s_hSnowfallWait = CreateTimer(SNOWFALL_WAIT, Timer_Snowfall, _, TIMER_FLAG_NO_MAPCHANGE);
		return;
	}
	if (!s_bSnowfallPlanned)
	{
		Snowfall_PlanStart();
		s_hSnowfallWait = CreateTimer(SNOWFALL_SLICE, Timer_SnowfallPlan, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
		return;
	}
	Snowfall_Create(!was);
}

public Action Timer_Snowfall(Handle timer)
{
	s_hSnowfallWait = null;
	if (s_bSnowfallWanted)
	{
		Snowfall_Create(false);
	}
	return Plugin_Stop;
}

static int Snowfall_Remove()
{
	int gone = 0;
	for (int i = 0; i < sizeof(s_iSnowRefs); i++)
	{
		int entity = Snowfall_Entity(i);
		if (entity != -1)
		{
			RemoveEntity(entity);
			gone += i < SNOWBOX_MAX ? 1 : 0;
		}
	}
	Snowfall_Forget();
	return gone;
}

/**
 * The ground under open sky at one corner of the grid, looking down from high
 * over the play area: the first air there has the sky over it, or this is no
 * open ground. Ground far over or under the play area is not part of it, such as
 * the small model of the skybox.
 */
static float Snowfall_Corner(float x, float y, float &sky)
{
	float start[3], end[3];
	start[0] = x;
	start[1] = y;
	start[2] = s_flSnowfallHigh + SNOWFALL_TOP;
	while (TR_PointOutsideWorld(start))
	{
		start[2] -= SNOWFALL_DOWN;
		if (start[2] < s_flSnowfallGrid[2])
		{
			return SNOWBOX_CLOSED;
		}
	}
	if (!Sky_IsOpenAbove(start, MASK_SOLID_BRUSHONLY, sky))
	{
		return SNOWBOX_CLOSED;
	}
	end = start;
	end[2] = s_flSnowfallGrid[2];
	TR_TraceRayFilter(start, end, MASK_SOLID_BRUSHONLY | MASK_WATER, RayType_EndPoint, Sky_TraceWorldOnly);
	if (TR_StartSolid() || !TR_DidHit() || Sky_HitSky())
	{
		return SNOWBOX_CLOSED;
	}
	TR_GetEndPosition(end);
	return end[2] > s_flSnowfallHigh ? SNOWBOX_CLOSED : end[2];
}

/** Starts the plan of this map's boxes: the grid over the play area. */
static void Snowfall_PlanStart()
{
	s_iSnowfallPlans = 0;
	s_iSnowfallOpen = 0;
	s_iSnowfallColumn = 0;
	s_flSnowfallSlice = 0.0;
	float maxs[3];
	Sky_PlayArea(s_flSnowfallGrid, maxs);
	for (int axis = 0; axis < 2; axis++)
	{
		float size = maxs[axis] - s_flSnowfallGrid[axis] + SNOWFALL_MARGIN * 2.0;
		int cells = RoundToCeil(size / SNOWBOX_CELL);
		s_iSnowfallCells[axis] = cells > SNOWBOX_GRID ? SNOWBOX_GRID : cells;
		// The grid sits over the middle.
		s_flSnowfallGrid[axis] = (s_flSnowfallGrid[axis] + maxs[axis] - float(s_iSnowfallCells[axis]) * SNOWBOX_CELL) * 0.5;
	}
	s_flSnowfallGrid[2] -= SNOWFALL_DEEP;
	s_flSnowfallHigh = maxs[2] + SNOWFALL_DEEP;
}

/**
 * One small part of the plan, so the server never stands still for it: first
 * the ground, a few columns at a time, then one box at a time, the biggest
 * piece of open, level ground that is left. True when all of it is done.
 */
static bool Snowfall_PlanSlice()
{
	int columns = s_iSnowfallCells[0], rows = s_iSnowfallCells[1];
	if (s_iSnowfallColumn <= columns)
	{
		for (int i = 0; i < SNOWFALL_COLUMNS && s_iSnowfallColumn <= columns; i++)
		{
			for (int y = 0; y <= rows; y++)
			{
				int at = SnowBox_At(s_iSnowfallColumn, y);
				s_flSnowGround[at] = Snowfall_Corner(s_flSnowfallGrid[0] + float(s_iSnowfallColumn) * SNOWBOX_CELL,
					s_flSnowfallGrid[1] + float(y) * SNOWBOX_CELL, s_flSnowSky[at]);
			}
			s_iSnowfallColumn++;
		}
		if (s_iSnowfallColumn > columns)
		{
			SnowFar_Plan(s_flSnowGround, s_flSnowSky, columns, rows, s_flSnowfallGrid); // before the corners are gone
			Snowfall_PlanCells(columns, rows);
		}
		return false;
	}
	int boxX, boxY, wide, tall;
	float ground;
	if (s_iSnowfallPlans >= SNOWBOX_MAX || SnowBox_Take(s_flSnowGround, columns, rows, boxX, boxY, wide, tall, ground) == 0)
	{
		return true;
	}
	float sky = ground;
	for (int x = boxX; x <= boxX + wide; x++)
	{
		for (int y = boxY; y <= boxY + tall; y++)
		{
			float corner = s_flSnowSky[SnowBox_At(x, y)];
			sky = corner > sky ? corner : sky;
		}
	}
	int box = s_iSnowfallPlans;
	s_flSnowMins[box][0] = s_flSnowfallGrid[0] + float(boxX) * SNOWBOX_CELL;
	s_flSnowMins[box][1] = s_flSnowfallGrid[1] + float(boxY) * SNOWBOX_CELL;
	s_flSnowMins[box][2] = ground;
	s_flSnowMaxs[box][0] = s_flSnowMins[box][0] + float(wide) * SNOWBOX_CELL;
	s_flSnowMaxs[box][1] = s_flSnowMins[box][1] + float(tall) * SNOWBOX_CELL;
	s_flSnowMaxs[box][2] = sky - ground > SNOWBOX_HEIGHT ? ground + SNOWBOX_HEIGHT : sky;
	s_iSnowfallPlans += SnowBox_Allowed(SNOWBOX_TYPE, box, s_flSnowMins[box], s_flSnowMaxs[box]) ? 1 : 0;
	return false;
}

/** The corners become cells, in place: a cell only reads itself and later corners. */
static void Snowfall_PlanCells(int columns, int rows)
{
	for (int x = 0; x < columns; x++)
	{
		for (int y = 0; y < rows; y++)
		{
			float a = s_flSnowGround[SnowBox_At(x, y)], b = s_flSnowGround[SnowBox_At(x + 1, y)];
			float c = s_flSnowGround[SnowBox_At(x, y + 1)], d = s_flSnowGround[SnowBox_At(x + 1, y + 1)];
			s_iSnowfallOpen += a != SNOWBOX_CLOSED && b != SNOWBOX_CLOSED && c != SNOWBOX_CLOSED && d != SNOWBOX_CLOSED ? 1 : 0;
			s_flSnowGround[SnowBox_At(x, y)] = SnowBox_Cell(a, b, c, d);
		}
	}
}

public Action Timer_SnowfallPlan(Handle timer)
{
	float began = GetEngineTime();
	bool done = Snowfall_PlanSlice();
	float took = (GetEngineTime() - began) * 1000.0;
	s_flSnowfallSlice = took > s_flSnowfallSlice ? took : s_flSnowfallSlice;
	if (!done)
	{
		return Plugin_Continue;
	}
	s_hSnowfallWait = null;
	s_bSnowfallPlanned = true;
	if (s_bSnowfallWanted)
	{
		Snowfall_Create(true);
	}
	return Plugin_Stop;
}

/** Makes the entity of a box or a stand and keeps it in `slot`; -1 when it could not be made. */
int Snowfall_Add(int slot, const char[] model, const float middle[3], const float at[3], const float mins[3], const float maxs[3])
{
	int entity = Snowfall_Make(model, middle, at, mins, maxs);
	if (entity == -1)
	{
		return -1;
	}
	s_iSnowRefs[slot] = EntIndexToEntRef(entity);
	if (s_bSnowfallHooked)
	{
		Snowfall_Hook(entity, true);
	}
	return entity;
}

static void Snowfall_Create(bool first)
{
	char model[PLATFORM_MAX_PATH];
	float middle[3];
	if (s_iSnowfallPlans == 0 || !Snowfall_Model(model, sizeof(model), middle))
	{
		if (first)
		{
			LogMessage("Weather: %s, no snow on this map", s_iSnowfallPlans == 0 ? "no open ground" : "no trigger to borrow a model from");
		}
		return;
	}
	if (!Titan_EntityRoom(TITAN_ENTITY_RESERVE + s_iSnowfallPlans))
	{
		LogMessage("Weather: no room for %d more entities, no snow", s_iSnowfallPlans);
		return;
	}
	float area = 0.0;
	for (int i = 0; i < s_iSnowfallPlans; i++)
	{
		float at[3];
		AddVectors(s_flSnowMins[i], s_flSnowMaxs[i], at);
		ScaleVector(at, 0.5);
		if (!SnowBox_Allowed(SNOWBOX_TYPE, i, s_flSnowMins[i], s_flSnowMaxs[i])
			|| Snowfall_Add(i, model, middle, at, s_flSnowMins[i], s_flSnowMaxs[i]) == -1)
		{
			break;
		}
		s_iSnowfallUp = i + 1;
		area += (s_flSnowMaxs[i][0] - s_flSnowMins[i][0]) * (s_flSnowMaxs[i][1] - s_flSnowMins[i][1]);
	}
	if (s_iSnowfallUp == 0)
	{
		LogError("Weather: the snow boxes could not be made");
		return;
	}
	Snowfall_UpdateTransmit(0);
	bool close = SnowStand_Start();
	LogMessage("Weather: snow on (type %d, at most %d flakes a player, %s, %d boxes over %.1f of %.1f million square units of open ground, biggest %.0f x %.0f x %.0f, model %s, planned in parts of at most %.0f ms)",
		SNOWBOX_TYPE, SNOWBOX_FLAKES, close ? "close around each player" : "thin: no trigger is big enough to bring it close", s_iSnowfallUp, area / 1000000.0, float(s_iSnowfallOpen) * SNOWBOX_CELL * SNOWBOX_CELL / 1000000.0, s_flSnowMaxs[0][0] - s_flSnowMins[0][0],
		s_flSnowMaxs[0][1] - s_flSnowMins[0][1], s_flSnowMaxs[0][2] - s_flSnowMins[0][2], model, s_flSnowfallSlice);
}

/** The transmit hooks are on only while a player in game (other than `leaving`) has `snow` off. */
void Snowfall_UpdateTransmit(int leaving)
{
	if (s_iSnowfallUp == 0)
	{
		return;
	}
	bool hide = false;
	for (int client = 1; client <= MaxClients && !hide; client++)
	{
		hide = client != leaving && !g_bSnowSetting[client] && Seasonal_IsHuman(client);
	}
	if (hide == s_bSnowfallHooked)
	{
		return;
	}
	s_bSnowfallHooked = hide;
	for (int i = 0; i < sizeof(s_iSnowRefs); i++)
	{
		int entity = Snowfall_Entity(i);
		if (entity != -1)
		{
			Snowfall_Hook(entity, hide);
		}
	}
}

static void Snowfall_Hook(int entity, bool hide)
{
	if (hide)
	{
		Snowfall_Send(entity, 0); // "always" skips the hook
		SDKHook(entity, SDKHook_SetTransmit, Hook_SnowfallTransmit);
	}
	else
	{
		SDKUnhook(entity, SDKHook_SetTransmit, Hook_SnowfallTransmit);
		Snowfall_Send(entity, FL_EDICT_ALWAYS);
	}
}

public Action Hook_SnowfallTransmit(int entity, int viewer)
{
	Snowfall_Send(entity, 0); // the engine has just set it to "always" again
	return viewer > 0 && viewer <= MaxClients && !g_bSnowSetting[viewer] ? Plugin_Handled : Plugin_Continue;
}

// titan-effects: painted trails and backblings (#309). A Paint Can's colour of
// the worn copy is `loadout.slots.<key>.paint`: "RRGGBB", or a gradient
// "<sweep|pulse> <seconds> <RRGGBB>..." (include/titan/common/shimmer.inc). The
// engine multiplies the picture or the model by the colour of the entity. A
// gradient shows one colour at a time over the whole of it.

/** Seconds between two colours of a gradient. */
#define PAINT_TICK 0.2

void Paint_Init()
{
	CreateTimer(PAINT_TICK, Timer_Paint, _, TIMER_REPEAT);
}

void Paint_Reset(int client)
{
	g_sTrailPaint[client][0] = '\0';
	g_sBackblingPaint[client][0] = '\0';
}

/** Does this paint change its colour with time? */
static bool Paint_Moves(const char[] spec)
{
	return FindCharInString(spec, ' ') != -1;
}

/** Colours `entity` with a paint; white ("" or a broken spec) shows it as it is. */
void Paint_Apply(int entity, const char[] spec)
{
	int rgb[3] = { 255, 255, 255 };
	int value;
	if (Paint_Moves(spec))
	{
		int stops[TITAN_GRADIENT_STOPS_MAX];
		int count;
		float period;
		int mode = Titan_ParseGradient(spec, stops, count, period);
		Titan_GradientColor(mode, stops, count, period, GetGameTime(), 0.0, rgb);
	}
	else if (strlen(spec) == 6 && StringToIntEx(spec, value, 16) == 6)
	{
		rgb[0] = (value >> 16) & 0xFF;
		rgb[1] = (value >> 8) & 0xFF;
		rgb[2] = value & 0xFF;
	}
	SetEntityRenderColor(entity, rgb[0], rgb[1], rgb[2], 255);
}

/** The next colour of a gradient on the entity behind `ref`; nothing for one colour. */
static void Paint_Move(int ref, const char[] spec)
{
	int entity = EntRefToEntIndex(ref);
	if (entity > MaxClients && Paint_Moves(spec))
	{
		Paint_Apply(entity, spec);
	}
}

public Action Timer_Paint(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			Paint_Move(g_iTrail[client], g_sTrailPaint[client]);
			Paint_Move(g_iBackblingRef[client], g_sBackblingPaint[client]);
			Paint_Move(g_iTrailCopy[client], g_sTrailPaintCopied[client]);
		}
	}
	return Plugin_Continue;
}

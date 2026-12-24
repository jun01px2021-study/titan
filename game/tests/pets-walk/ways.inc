// Part of pets-walk-test.sp: the ways up and the places for a jump, found on the nav mesh.

/** pw_look: the ways and the places for a jump of this map, some in every frame. */
Action Command_Look(int args)
{
	g_hWays.Clear();
	g_hSpots.Clear();
	g_hStarts.Clear();
	for (int i = 0; i < Way_Count; i++)
	{
		g_iFound[i] = 0;
	}
	for (int i = 0; i < TheNavAreas.Count; i++) // not GetNavAreaByID: an id that no area has stops the server
	{
		g_hStarts.Push(TheNavAreas.Get(i));
	}
	int seed = 7; // the same order in every run
	for (int i = g_hStarts.Length - 1; i > 0; i--)
	{
		seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF;
		g_hStarts.SwapAt(i, (seed >> 8) % (i + 1));
	}
	g_iLook = 0;
	LogMessage("PW looks at %d areas", g_hStarts.Length);
	RequestFrame(Frame_Look);
	return Plugin_Handled;
}

void Frame_Look()
{
	for (int i = 0; i < PER_FRAME && g_iLook < g_hStarts.Length; i++)
	{
		CNavArea area = g_hStarts.Get(g_iLook++);
		LookUp(area);
		LookOpen(area);
	}
	if (g_iLook < g_hStarts.Length)
	{
		RequestFrame(Frame_Look);
		return;
	}
	LogMessage("PW looked: %d stairs, %d ramps, %d with a ledge, %d places to jump", g_iFound[Way_Stairs], g_iFound[Way_Ramp],
		g_iFound[Way_Ledge], g_hSpots.Length);
}

bool Usable(CNavArea area)
{
	return (area.GetAttributes() & (NAV_MESH_CROUCH | NAV_MESH_JUMP)) == 0 && !area.IsBlocked(2);
}

/** A player fits here and stands on the ground. */
bool Fits(const float at[3])
{
	float from[3], to[3];
	from = at;
	from[2] += 20.0;
	to = from;
	to[2] += 1.0;
	TR_TraceHullFilter(from, to, view_as<float>({ -25.0, -25.0, 0.0 }), view_as<float>({ 25.0, 25.0, 83.0 }), MASK_PLAYERSOLID, Filter_Map);
	if (TR_DidHit())
	{
		return false;
	}
	float floor;
	return Floor(at, floor) && FloatAbs(floor - at[2]) < 20.0;
}

/**
 * Where an owner stands here: from above, as a player who starts inside the ground of a hill is stuck there and no
 * trace from the inside says so. False: nothing flat, or something is in the way.
 */
bool Stands(float at[3])
{
	float from[3], to[3], normal[3], hit[3];
	from = at;
	from[2] += 60.0;
	to = at;
	to[2] -= 20.0;
	TR_TraceHullFilter(from, to, view_as<float>({ -25.0, -25.0, 0.0 }), view_as<float>({ 25.0, 25.0, 83.0 }), MASK_PLAYERSOLID, Filter_NoPlayer);
	TR_GetPlaneNormal(null, normal);
	TR_GetEndPosition(hit);
	if (!TR_DidHit() || TR_StartSolid() || normal[2] < 0.7 || hit[2] - at[2] > 20.0)
	{
		return false;
	}
	at[2] = hit[2];
	return true;
}

bool Filter_NoPlayer(int entity, int mask)
{
	return entity == 0 || (entity > MaxClients && !IsPet(entity));
}

bool Floor(const float at[3], float &floor)
{
	float from[3], to[3], hit[3];
	from = at;
	from[2] += 40.0;
	to = at;
	to[2] -= 1500.0;
	TR_TraceRayFilter(from, to, MASK_NPCSOLID, RayType_EndPoint, Filter_Map);
	if (!TR_DidHit() || TR_StartSolid())
	{
		return false;
	}
	TR_GetEndPosition(hit);
	floor = hit[2];
	return true;
}

bool Clear(const float a[3], const float b[3])
{
	float from[3], to[3];
	from = a;
	from[2] += 45.0;
	to = b;
	to[2] += 45.0;
	TR_TraceHullFilter(from, to, view_as<float>({ -12.0, -12.0, 0.0 }), view_as<float>({ 12.0, 12.0, 30.0 }), MASK_NPCSOLID, Filter_Map);
	return !TR_DidHit();
}

void LookUp(CNavArea start)
{
	if (!Usable(start))
	{
		return;
	}
	Way way;
	start.GetCenter(way.low);
	ArrayList points = new ArrayList(3);
	points.PushArray(way.low);
	CNavArea at = start;
	float here[3], length = 0.0;
	here = way.low;
	while (length < 900.0)
	{
		CNavArea best = NULL_AREA;
		float most = 4.0, through[3], to[3];
		for (NavDirType dir = NORTH; dir < NUM_DIRECTIONS; dir++)
		{
			for (int i = 0; i < at.GetAdjacentCount(dir); i++)
			{
				CNavArea next = at.GetAdjacentArea(dir, i);
				if (next == NULL_AREA || !next.IsConnected(at, OppositeDirection(dir)) || !Usable(next))
				{
					continue;
				}
				float center[3], portal[3], half;
				next.GetCenter(center);
				if (center[2] - here[2] <= most)
				{
					continue;
				}
				at.ComputePortal(next, dir, portal, half);
				portal[2] = next.GetZ(portal[0], portal[1]);
				if (!Clear(here, portal) || !Clear(portal, center))
				{
					continue;
				}
				most = center[2] - here[2];
				best = next;
				through = portal;
				to = center;
			}
		}
		if (best == NULL_AREA)
		{
			break;
		}
		length += GetVectorDistance(here, through) + GetVectorDistance(through, to);
		points.PushArray(through);
		points.PushArray(to);
		here = to;
		at = best;
	}
	way.high = here;
	float flat[2];
	flat[0] = way.high[0] - way.low[0];
	flat[1] = way.high[1] - way.low[1];
	float gap = SquareRoot(flat[0] * flat[0] + flat[1] * flat[1]);
	if (gap >= 180.0 && way.high[2] - way.low[2] >= 60.0 && GetVectorDistance(way.low, way.high) < 950.0
		&& IsNew(way.low, way.high) && Fits(way.low) && Fits(way.high))
	{
		way.kind = KindOf(points);
		if (way.kind != -1 && g_iFound[way.kind] < g_iWanted[way.kind])
		{
			g_iFound[way.kind]++;
			g_hWays.PushArray(way);
			LogMessage("PW way %d: %s, %.0f up over %.0f units, setpos %.0f %.0f %.0f", g_hWays.Length - 1, g_sWays[way.kind], way.high[2] - way.low[2],
				length, way.low[0], way.low[1], way.low[2]);
		}
	}
	delete points;
}

bool IsNew(const float low[3], const float high[3])
{
	for (int i = 0; i < g_hWays.Length; i++)
	{
		Way other;
		g_hWays.GetArray(i, other);
		if (GetVectorDistance(low, other.low) < 200.0 || GetVectorDistance(high, other.high) < 200.0)
		{
			return false;
		}
	}
	return true;
}

/** The floor every 4 units along the way: stairs go up in jumps, a ramp does not. -1: there is a hole. */
int KindOf(ArrayList points)
{
	int steps = 0;
	bool ledge = false;
	float before = -99999.0;
	for (int i = 1; i < points.Length; i++)
	{
		float a[3], b[3], at[3], floor;
		points.GetArray(i - 1, a);
		points.GetArray(i, b);
		int parts = RoundToCeil(GetVectorDistance(a, b) / 4.0);
		for (int n = 0; n < parts; n++)
		{
			for (int k = 0; k < 3; k++)
			{
				at[k] = a[k] + (b[k] - a[k]) * float(n) / float(parts);
			}
			if (!Floor(at, floor))
			{
				return -1;
			}
			if (before > -99998.0)
			{
				float up = FloatAbs(floor - before);
				if (up > 60.0)
				{
					return -1;
				}
				ledge = ledge || up > 18.5;
				steps += up > 5.5 ? 1 : 0;
			}
			before = floor;
		}
	}
	return ledge ? Way_Ledge : (steps >= 3 ? Way_Stairs : Way_Ramp);
}

void LookOpen(CNavArea area)
{
	if (g_hSpots.Length >= 12 || !Usable(area) || area.GetSizeX() < 90.0 || area.GetSizeY() < 90.0)
	{
		return;
	}
	float at[3], up[3];
	area.GetCenter(at);
	at[2] += 2.0;
	up = at;
	up[2] += OPEN;
	TR_TraceHullFilter(at, up, view_as<float>({ -40.0, -40.0, 20.0 }), view_as<float>({ 40.0, 40.0, 90.0 }), MASK_PLAYERSOLID, Filter_Map);
	if (TR_DidHit() || !Stands(at))
	{
		return;
	}
	for (int i = 0; i < g_hSpots.Length; i++)
	{
		float other[3];
		g_hSpots.GetArray(i, other);
		if (GetVectorDistance(at, other) < 400.0)
		{
			return;
		}
	}
	g_hSpots.PushArray(at);
}

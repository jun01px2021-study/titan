// The measuring part of supply-shape-test.sp: where the boxes of a prop are, where players and shots stop, and the area
// that takes a gem.

#define MISS -1000.0
#define FAR 600.0
#define EFL_FORCE_CHECK_TRANSMIT 128
#define MASK_TF_SHOT (MASK_SOLID|CONTENTS_HITBOX) // what TF2 traces its bullets with

/** The visible prop: the one entity with shot boxes that is not a shot box. */
int Shape_Find()
{
	int found = -1;
	for (int entity = MaxClients + 1; entity < TITAN_ENTITY_SLOTS && entity < GetMaxEntities(); entity++)
	{
		if (IsValidEntity(entity) && g_iShotBox[entity] != INVALID_ENT_REFERENCE && g_iShotBoxOwner[entity] == INVALID_ENT_REFERENCE)
		{
			if (found != -1)
			{
				LogError("Shape test: more than one prop");
			}
			found = entity;
		}
	}
	return found;
}

/** Everything of the prop stops the trace, so a hit on something else than a shot box shows. Not debris: no shot meets it. */
public bool Trace_Prop(int entity, int mask, any prop)
{
	if (GetEntProp(entity, Prop_Send, "m_CollisionGroup") == SUPPLY_COLLISION_DEBRIS)
	{
		return false;
	}
	return entity == prop || entity == GetEntPropEnt(prop, Prop_Data, "m_pParent") || Supply_ShotTarget(entity) == prop;
}

/** How far from the prop's middle, along a direction, a trace towards it stops. */
float Shape_Stop(int prop, const float middle[3], float direction, float off, float low, float half, float tall, int mask)
{
	float from[3], to[3], mins[3], maxs[3], end[3];
	float x = Cosine(DegToRad(direction)), y = Sine(DegToRad(direction));
	mins[0] = mins[1] = -half;
	maxs[0] = maxs[1] = half;
	maxs[2] = tall;
	from[0] = middle[0] + x * FAR - y * off;
	from[1] = middle[1] + y * FAR + x * off;
	from[2] = low;
	to[0] = middle[0] - x * FAR - y * off;
	to[1] = middle[1] - y * FAR + x * off;
	to[2] = low;
	Handle trace = half > 0.0 ? TR_TraceHullFilterEx(from, to, mins, maxs, mask, Trace_Prop, prop, TRACE_ENTITIES_ONLY)
		: TR_TraceRayFilterEx(from, to, mask, RayType_EndPoint, Trace_Prop, prop, TRACE_ENTITIES_ONLY);
	float stop = MISS;
	if (TR_DidHit(trace))
	{
		TR_GetEndPosition(end, trace);
		stop = (end[0] - middle[0]) * x + (end[1] - middle[1]) * y;
		if (g_iShotBoxOwner[TR_GetEntityIndex(trace)] == INVALID_ENT_REFERENCE)
		{
			LogError("Shape test: %s: a trace stops at entity %d, which is no shot box", g_sName, TR_GetEntityIndex(trace));
		}
	}
	delete trace;
	return stop;
}

public Action Shape_Landed(Handle timer)
{
	int prop = Shape_Find();
	g_iProp = prop == -1 ? INVALID_ENT_REFERENCE : EntIndexToEntRef(prop);
	if (prop == -1)
	{
		LogError("Shape test: %s has no shot box", g_sName);
		return Plugin_Stop;
	}
	char model[PLATFORM_MAX_PATH];
	float pos[3], ang[3], mins[3], maxs[3], at[3], down[3], low = 99999.0, high = -99999.0;
	GetEntPropString(prop, Prop_Data, "m_ModelName", model, sizeof(model));
	GetEntPropVector(prop, Prop_Data, "m_vecAbsOrigin", pos);
	GetEntPropVector(prop, Prop_Data, "m_angAbsRotation", ang);
	down = pos;
	down[2] -= 2000.0;
	at = pos;
	at[2] += 40.0; // some models have their origin under their foot, in the ground
	TR_TraceRayFilter(at, down, MASK_SOLID, RayType_EndPoint, Trace_WorldOnly);
	TR_GetEndPosition(down);
	File file = OpenFile(DUMP, "a");
	file.WriteLine("prop %s %s %.3f %.1f %.2f", g_sName, model, GetEntPropFloat(prop, Prop_Send, "m_flModelScale"), ang[1], down[2] - pos[2]);
	int unsent;
	g_iBoxCount = 0;
	for (int ref = g_iShotBox[prop]; ref != INVALID_ENT_REFERENCE && g_iBoxCount < SUPPLY_PARTS;)
	{
		int box = EntRefToEntIndex(ref);
		g_iBoxes[g_iBoxCount++] = ref;
		ref = g_iShotBox[box];
		GetEntPropVector(box, Prop_Data, "m_vecAbsOrigin", at);
		GetEntPropVector(box, Prop_Send, "m_vecMins", mins);
		GetEntPropVector(box, Prop_Send, "m_vecMaxs", maxs);
		for (int k = 0; k < 3; k++)
		{
			mins[k] += at[k] - pos[k];
			maxs[k] += at[k] - pos[k];
		}
		low = mins[2] < low ? mins[2] : low;
		high = maxs[2] > high ? maxs[2] : high;
		file.WriteLine("box %.3f %.3f %.3f %.3f %.3f %.3f", mins[0], mins[1], mins[2], maxs[0], maxs[1], maxs[2]);
		// What a player's game needs to stop at the box too: it is sent, it has a model there, and it is solid.
		if (!(GetEntProp(box, Prop_Data, "m_iEFlags") & EFL_FORCE_CHECK_TRANSMIT)
			|| GetEntProp(box, Prop_Send, "m_nModelIndexOverrides", 4, 0) != PrecacheModel(MDL_SUPPLY_EMPTY)
			|| PrecacheModel(MDL_SUPPLY_EMPTY) < 1 || GetEntProp(box, Prop_Send, "m_nSolidType") != SUPPLY_SOLID_BBOX
			|| GetEntProp(box, Prop_Send, "m_usSolidFlags") & 4 || GetEntityRenderMode(box) != RENDER_NONE)
		{
			unsent++;
		}
	}
	float from = pos[2] + low;
	for (int d = 0; d < 16; d++)
	{
		float direction = 22.5 * d + 11.25;
		for (float off = -20.0; off <= 20.0; off += 20.0)
		{
			file.WriteLine("walk %.2f %.1f %.3f %.3f", direction, off, low + 1.0, Shape_Stop(prop, pos, direction, off, from + 1.0, 24.5, 82.0, MASK_PLAYERSOLID));
		}
		for (int i = 0; i < 12; i++)
		{
			float z = low + (high - low) * (i + 0.5) / 12.0;
			file.WriteLine("shot %.2f 0 %.3f %.3f", direction, z, Shape_Stop(prop, pos, direction, 0.0, pos[2] + z, 0.0, 0.0, MASK_TF_SHOT));
		}
	}
	delete file;
	float loot[3];
	int carrier = GetEntPropEnt(prop, Prop_Data, "m_pParent");
	Supply_LootPoint(carrier, loot);
	LogMessage("Shape test: %s landed: %d boxes, %d a player's game would miss, floor %.1f below its foot, tilt %.0f %.0f, %d pickups, loot starts %.0f above its top",
		g_sName, g_iBoxCount, unsent, pos[2] + low - down[2], ang[0], ang[2], Shape_Pickups(), loot[2] - pos[2] - high);
	return Plugin_Stop;
}

int Shape_Pickups()
{
	int count, entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_halloween_pickup")) != -1)
	{
		count++;
	}
	return count;
}

public Action Shape_Gem(int args)
{
	char season[16];
	GetCmdArg(1, season, sizeof(season));
	Shape_Clear(0);
	Shape_Season(season);
	float pos[3], mins[3], maxs[3];
	pos = g_flSpot;
	pos[2] += 64.0;
	Floor_SpawnGems(pos, 1, SOURCE_DROP);
	int gem = -1, entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_halloween_pickup")) != -1)
	{
		gem = GetEntProp(entity, Prop_Data, "m_iEFlags") & 1 ? gem : entity; // 1: on its way out
	}
	if (gem == -1)
	{
		LogError("Shape test: no gem");
		return Plugin_Handled;
	}
	char model[PLATFORM_MAX_PATH];
	GetEntPropString(gem, Prop_Data, "m_ModelName", model, sizeof(model));
	GetEntPropVector(gem, Prop_Send, "m_vecMins", mins);
	GetEntPropVector(gem, Prop_Send, "m_vecMaxs", maxs);
	File file = OpenFile(DUMP, "a");
	file.WriteLine("gem gem-%s %s %.3f %.2f %.2f %.2f %.2f %.2f %.2f", season, model, GetEntPropFloat(gem, Prop_Send, "m_flModelScale"),
		mins[0], mins[1], mins[2], maxs[0], maxs[1], maxs[2]);
	delete file;
	LogMessage("Shape test: gem %s is taken from %d units around it", season, GetEntProp(gem, Prop_Send, "m_triggerBloat"));
	return Plugin_Handled;
}

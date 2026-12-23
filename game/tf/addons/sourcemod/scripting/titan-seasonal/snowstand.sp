// titan-seasonal: the snow falls close to each player (titantf/titan#1326).
// Included by weather.sp.
//
// TF2's client puts all of its 500 flakes within 256 units of a player whose
// eyes are in the brush model of any snow box (snowfall.sp says the rest). So
// every player has one more func_precipitation, the "stand": its brush model
// goes where they go, and its own snow box is tiny and far under the map, so no
// flake ever falls in that one. Everyone is sent every stand, but the client
// only asks where its own eyes are, and its limit of 500 flakes stays the same.

#define SNOWSTAND_SECONDS 0.1      // how often the stands follow their players
#define SNOWSTAND_LEAD    0.2      // seconds ahead of the player: the wait above, and the way to the client
#define SNOWSTAND_UNDER   2048.0   // the box of a stand is this far under the grid
#define SNOWSTAND_BOX     8.0

static Handle s_hSnowStand;                // the stands follow their players
static char s_sSnowStandModel[PLATFORM_MAX_PATH];
static float s_flSnowStandMiddle[3];       // of that model
static float s_flSnowStandReach;           // this far from its middle is still in it, 0 = this map has no such trigger
static float s_flSnowStandAt[MAXPLAYERS + 1][3]; // where the middle of each stand is

void SnowStand_OnMapStart()
{
	s_hSnowStand = null; // TIMER_FLAG_NO_MAPCHANGE
}

/** The boxes are up: every player gets a stand. False when this map has no trigger that is big enough. */
bool SnowStand_Start()
{
	SnowStand_Model();
	if (s_flSnowStandReach > 0.0 && s_hSnowStand == null)
	{
		s_hSnowStand = CreateTimer(SNOWSTAND_SECONDS, Timer_SnowStand, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
	return s_flSnowStandReach > 0.0;
}

/** `point` is in the brush of this trigger, asked the way the client does. */
static bool SnowStand_Solid(int entity, const float point[3])
{
	TR_ClipRayToEntity(point, point, MASK_SOLID, RayType_EndPoint, entity);
	return TR_StartSolid();
}

/**
 * The model of the stands: the smallest trigger whose brush is solid for 96
 * units around its middle (48 when there is none), so a player stays in it
 * between two moves. Many triggers have a hole or a corner in the middle.
 */
static void SnowStand_Model()
{
	static const float reaches[] = { 48.0, 96.0 };
	float best = 0.0;
	s_flSnowStandReach = 0.0;
	for (int c = 0; c < sizeof(g_sSnowModelClasses); c++)
	{
		int entity = -1;
		while ((entity = FindEntityByClassname(entity, g_sSnowModelClasses[c])) != -1)
		{
			char name[PLATFORM_MAX_PATH];
			GetEntPropString(entity, Prop_Data, "m_ModelName", name, sizeof(name));
			if (name[0] != '*' || !IsModelPrecached(name))
			{
				continue;
			}
			float mins[3], maxs[3], middle[3], at[3];
			GetEntPropVector(entity, Prop_Data, "m_angAbsRotation", at);
			if (at[0] != 0.0 || at[1] != 0.0 || at[2] != 0.0)
			{
				continue; // ours is not turned
			}
			GetEntPropVector(entity, Prop_Send, "m_vecMins", mins);
			GetEntPropVector(entity, Prop_Send, "m_vecMaxs", maxs);
			GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", at);
			AddVectors(mins, maxs, middle);
			ScaleVector(middle, 0.5);
			AddVectors(at, middle, at);
			float size = (maxs[0] - mins[0]) * (maxs[1] - mins[1]) * (maxs[2] - mins[2]);
			float reach = 0.0;
			for (int r = 0; r < sizeof(reaches) && SnowStand_Around(entity, at, reaches[r]); r++)
			{
				reach = reaches[r];
			}
			if (reach > s_flSnowStandReach || (reach > 0.0 && reach == s_flSnowStandReach && size < best))
			{
				best = size;
				s_flSnowStandReach = reach;
				s_flSnowStandMiddle = middle;
				strcopy(s_sSnowStandModel, sizeof(s_sSnowStandModel), name);
			}
		}
	}
}

/** The brush of this trigger is solid at `middle` and at the eight corners `reach` from it. */
static bool SnowStand_Around(int entity, const float middle[3], float reach)
{
	for (int i = 0; i < 8; i++)
	{
		float point[3];
		for (int axis = 0; axis < 3; axis++)
		{
			point[axis] = middle[axis] + (i & (1 << axis) ? reach : -reach);
		}
		if (!SnowStand_Solid(entity, point))
		{
			return false;
		}
	}
	return SnowStand_Solid(entity, middle);
}

/** The stands go where their players go. One stays until all the snow goes: removing any of them stops everyone's snow. */
public Action Timer_SnowStand(Handle timer)
{
	if (!Snowfall_On())
	{
		s_hSnowStand = null;
		return Plugin_Stop;
	}
	float park[3];
	Snowfall_Under(SNOWSTAND_UNDER, park);
	for (int client = 1; client <= MaxClients; client++)
	{
		int entity = Snowfall_Entity(SNOWBOX_MAX + client);
		bool human = Seasonal_IsHuman(client) && g_bSnowSetting[client];
		if (entity == -1 && (!human || (entity = SnowStand_New(client, park)) == -1))
		{
			continue;
		}
		float at[3];
		if (!human || !SnowStand_At(client, at))
		{
			at = park;
		}
		if (GetVectorDistance(at, s_flSnowStandAt[client], true) > (s_flSnowStandReach * 0.25) * (s_flSnowStandReach * 0.25))
		{
			s_flSnowStandAt[client] = at;
			SubtractVectors(at, s_flSnowStandMiddle, at);
			TeleportEntity(entity, at, NULL_VECTOR, NULL_VECTOR);
		}
	}
	return Plugin_Continue;
}

static int SnowStand_New(int client, const float park[3])
{
	if (!Titan_CanSpawnEntity() || !Snowfall_Whole()) // a round restart has just taken the boxes
	{
		return -1;
	}
	float maxs[3];
	for (int axis = 0; axis < 3; axis++)
	{
		maxs[axis] = park[axis] + SNOWSTAND_BOX;
	}
	int entity = Snowfall_Add(SNOWBOX_MAX + client, s_sSnowStandModel, s_flSnowStandMiddle, park, park, maxs);
	s_flSnowStandAt[client] = park;
	return entity;
}

/** Where the stand of this player belongs: around their eyes, a moment ahead. False when they are not in the snow. */
static bool SnowStand_At(int client, float at[3])
{
	float velocity[3];
	GetClientEyePosition(client, at);
	if (!Snowfall_Near(at))
	{
		return false;
	}
	GetEntPropVector(client, Prop_Data, "m_vecAbsVelocity", velocity);
	ScaleVector(velocity, SNOWSTAND_LEAD);
	AddVectors(at, velocity, at);
	return true;
}

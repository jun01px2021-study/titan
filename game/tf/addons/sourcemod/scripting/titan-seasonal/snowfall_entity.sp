// titan-seasonal: one snow entity (titantf/titan#1326), a func_precipitation of
// the type with a limit, and the map's trigger its brush model is borrowed from.
// Included by weather.sp; snowfall.sp says why it is built like this.

#define SNOWFALL_NAME    "titan_snowfall"
// EFL_IN_SKYBOX: CBaseEntity::UpdateTransmitState then answers "always". The
// engine's own check would use the box in the wrong place (snowfall.sp).
#define SNOWFALL_SEND    (1 << 17)

/** Triggers a map surely has one of: nobody ever sees them, so their brush models can be borrowed. */
char g_sSnowModelClasses[][] =
{
	"func_respawnroom", "func_regenerate", "func_capturezone", "func_nobuild", "trigger_*"
};

/** The smallest trigger brush of the map (never drawn), and the middle of it. */
bool Snowfall_Model(char[] model, int maxlen, float middle[3])
{
	float best = -1.0;
	for (int c = 0; c < sizeof(g_sSnowModelClasses); c++)
	{
		int entity = -1;
		while ((entity = FindEntityByClassname(entity, g_sSnowModelClasses[c])) != -1)
		{
			char name[PLATFORM_MAX_PATH];
			GetEntPropString(entity, Prop_Data, "m_ModelName", name, sizeof(name));
			if (name[0] != '*' || !IsModelPrecached(name)) // SetModel on a model that is not precached stops the server
			{
				continue;
			}
			float mins[3], maxs[3];
			GetEntPropVector(entity, Prop_Send, "m_vecMins", mins);
			GetEntPropVector(entity, Prop_Send, "m_vecMaxs", maxs);
			float size = (maxs[0] - mins[0]) * (maxs[1] - mins[1]) * (maxs[2] - mins[2]);
			if (size > 0.0 && (best < 0.0 || size < best))
			{
				best = size;
				strcopy(model, maxlen, name);
				AddVectors(mins, maxs, middle);
				ScaleVector(middle, 0.5);
			}
		}
	}
	return best > 0.0;
}

/** One func_precipitation of the type with a limit: its brush model around `at`, its snow from `mins` to `maxs`. */
int Snowfall_Make(const char[] model, const float middle[3], const float at[3], const float mins[3], const float maxs[3])
{
	int entity = CreateEntityByName("func_precipitation");
	if (entity <= MaxClients)
	{
		return -1;
	}
	char type[4];
	IntToString(SNOWBOX_TYPE, type, sizeof(type));
	float origin[3];
	SubtractVectors(at, middle, origin);
	DispatchKeyValue(entity, "targetname", SNOWFALL_NAME);
	DispatchKeyValue(entity, "model", model);
	DispatchKeyValue(entity, "preciptype", type);
	DispatchKeyValue(entity, "renderamt", "100"); // under 255: the client never draws the brush itself
	DispatchKeyValueVector(entity, "origin", origin);
	if (!DispatchSpawn(entity))
	{
		RemoveEntity(entity);
		return -1;
	}
	Snowfall_Box(entity, mins, maxs);
	SetEntProp(entity, Prop_Data, "m_iEFlags", GetEntProp(entity, Prop_Data, "m_iEFlags") | SNOWFALL_SEND);
	Snowfall_Send(entity, FL_EDICT_ALWAYS);
	return entity;
}

/** The box the client reads, in both of its props (it works one out from the other). */
static void Snowfall_Box(int entity, const float mins[3], const float maxs[3])
{
	if (HasEntProp(entity, Prop_Send, "m_vecMinsPreScaled"))
	{
		SetEntPropVector(entity, Prop_Send, "m_vecMinsPreScaled", mins);
		SetEntPropVector(entity, Prop_Send, "m_vecMaxsPreScaled", maxs);
	}
	SetEntPropVector(entity, Prop_Send, "m_vecMins", mins);
	SetEntPropVector(entity, Prop_Send, "m_vecMaxs", maxs);
}

/** How the engine sends this entity: FL_EDICT_ALWAYS, or 0 to ask it (and the hook) for each player. */
void Snowfall_Send(int entity, int send)
{
	int flags = GetEdictFlags(entity);
	int want = (flags & ~(FL_EDICT_ALWAYS | FL_EDICT_DONTSEND | FL_EDICT_PVSCHECK)) | send;
	if (flags != want)
	{
		SetEdictFlags(entity, want);
	}
}

// titan-seasonal: the smokestacks of weather_fall.sp (titantf/titan#1857), included
// before it. Each player has one env_smokestack for each kind that falls around them,
// sent to them only. Here they are made, moved, turned on and off, and removed;
// weather_fall.sp says what falls around whom, and where.

#define FALL_MOVE        16.0   // smaller moves are not sent
#define FALL_EDICTS      2049   // places in the list of entities, and one more

static ConVar s_cvFallMax;       // titan_weather_fall_max
static bool s_bFallCapLogged;
static int s_iFallRef[MAXPLAYERS + 1][Fall_Count];  // each player's own smokestacks, 0 = none
static int s_iFallOwner[FALL_EDICTS];               // whose a smokestack is, by its index, for the transmit hook
static int s_iFallRateOf[MAXPLAYERS + 1][Fall_Count]; // the pieces a second it was made with
static bool s_bFallOn[MAXPLAYERS + 1][Fall_Count];  // it is falling
static float s_flFallX[MAXPLAYERS + 1][Fall_Count];
static float s_flFallY[MAXPLAYERS + 1][Fall_Count];
static float s_flFallZ[MAXPLAYERS + 1][Fall_Count];

void FallStack_Init()
{
	s_cvFallMax = CreateConVar("titan_weather_fall_max", "24",
		"Most players with leaves, rain, fireflies, mist, dust or a theme's snowflakes around them at once (one entity for each kind, sent to that player only).",
		_, true, 0.0, true, float(MAXPLAYERS));
}

void FallStack_OnMapStart()
{
	s_bFallCapLogged = false;
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		for (int i = 0; i < view_as<int>(Fall_Count); i++)
		{
			s_iFallRef[client][i] = 0;
			s_bFallOn[client][i] = false;
		}
	}
	for (int i = 0; i < FALL_EDICTS; i++)
	{
		s_iFallOwner[i] = 0;
	}
}

/** The most players with something around them at once. */
int FallStack_Max()
{
	return s_cvFallMax.IntValue;
}

/** This kind falls from here for the player: makes its smokestack, or moves the one they have. */
void Fall_Put(int client, FallKind kind, int rate, const float at[3])
{
	int entity = Fall_Entity(client, kind);
	if (entity == -1)
	{
		Fall_Create(client, kind, rate, at);
	}
	else if (FloatAbs(at[0] - s_flFallX[client][kind]) + FloatAbs(at[1] - s_flFallY[client][kind]) + FloatAbs(at[2] - s_flFallZ[client][kind]) > FALL_MOVE)
	{
		Fall_Moved(client, kind, at);
		TeleportEntity(entity, at, NULL_VECTOR, NULL_VECTOR);
	}
	Fall_Emit(client, kind, true);
}

/** Where a smokestack is now. */
static void Fall_Moved(int client, FallKind kind, const float at[3])
{
	s_flFallX[client][kind] = at[0];
	s_flFallY[client][kind] = at[1];
	s_flFallZ[client][kind] = at[2];
}

/** Takes away the player's smokestacks that are not of these rates. Returns how many. */
int Fall_Trim(int client, const int rates[Fall_Count])
{
	int gone = 0;
	for (int i = 1; i < view_as<int>(Fall_Count); i++)
	{
		if (s_iFallRef[client][i] != 0 && s_iFallRateOf[client][i] != rates[i])
		{
			gone += Fall_Drop(client, view_as<FallKind>(i)) ? 1 : 0;
		}
	}
	return gone;
}

/** No new pieces around the player; those in the air finish. */
void Fall_Stop(int client)
{
	for (int i = 1; i < view_as<int>(Fall_Count); i++)
	{
		Fall_Emit(client, view_as<FallKind>(i), false);
	}
}

static int Fall_Entity(int client, FallKind kind)
{
	int entity = s_iFallRef[client][kind] == 0 ? -1 : EntRefToEntIndex(s_iFallRef[client][kind]);
	return entity > MaxClients && IsValidEntity(entity) ? entity : -1;
}

/** This player has something falling around them. */
static bool Fall_HasAny(int client)
{
	for (int i = 1; i < view_as<int>(Fall_Count); i++)
	{
		if (Fall_Entity(client, view_as<FallKind>(i)) != -1)
		{
			return true;
		}
	}
	return false;
}

/** The player's own leaves, rain and so on; none at the cap or without room for an entity. */
static void Fall_Create(int client, FallKind kind, int rate, const float at[3])
{
	Fall_Drop(client, kind);
	int max = s_cvFallMax.IntValue, count = 0;
	for (int other = 1; other <= MaxClients; other++)
	{
		count += other != client && Fall_HasAny(other) ? 1 : 0;
	}
	if (count >= max)
	{
		if (!s_bFallCapLogged)
		{
			s_bFallCapLogged = true;
			LogMessage("Weather: %s at the cap of %d players (titan_weather_fall_max)", g_sFallNames[kind], max);
		}
		return;
	}
	int entity = Titan_CanSpawnEntity() ? CreateEntityByName("env_smokestack") : -1;
	if (entity <= MaxClients)
	{
		return;
	}
	DispatchKeyValueInt(entity, "Rate", rate);
	DispatchKeyValueInt(entity, "Speed", g_iFallSpeed[kind]);
	DispatchKeyValueInt(entity, "JetLength", g_iFallLength[kind]);
	DispatchKeyValueFloat(entity, "BaseSpread", g_flFallSpread[kind]);
	DispatchKeyValueFloat(entity, "SpreadSpeed", g_flFallDrift[kind]);
	DispatchKeyValueFloat(entity, "StartSize", g_flFallSize[kind]);
	DispatchKeyValueFloat(entity, "EndSize", g_flFallSize[kind]);
	DispatchKeyValueInt(entity, "Roll", g_iFallRoll[kind]);
	DispatchKeyValueInt(entity, "WindAngle", 45);
	DispatchKeyValueInt(entity, "WindSpeed", g_iFallWind[kind]);
	DispatchKeyValue(entity, "RenderColor", g_sFallColor[kind]);
	DispatchKeyValueInt(entity, "RenderAmt", g_iFallAlpha[kind]);
	DispatchKeyValue(entity, "RenderMode", "18");
	DispatchKeyValue(entity, "SmokeMaterial", g_sFallMaterial[kind]);
	DispatchKeyValue(entity, "angles", "180 0 0"); // the jet goes down
	DispatchKeyValueVector(entity, "origin", at);
	if (!DispatchSpawn(entity))
	{
		RemoveEntity(entity);
		return;
	}
	ActivateEntity(entity);
	SDKHook(entity, SDKHook_SetTransmit, Hook_FallTransmit);
	s_iFallRef[client][kind] = EntIndexToEntRef(entity);
	s_iFallRateOf[client][kind] = rate;
	s_iFallOwner[entity] = client;
	Fall_Moved(client, kind, at);
}

public Action Hook_FallTransmit(int entity, int viewer)
{
	return entity > 0 && entity < FALL_EDICTS && s_iFallOwner[entity] == viewer ? Plugin_Continue : Plugin_Handled;
}

/** Lets it fall around the player or stops new pieces (those in the air finish). */
void Fall_Emit(int client, FallKind kind, bool on)
{
	if (on == s_bFallOn[client][kind])
	{
		return;
	}
	int entity = Fall_Entity(client, kind);
	if (entity != -1)
	{
		s_bFallOn[client][kind] = on;
		AcceptEntityInput(entity, on ? "TurnOn" : "TurnOff");
	}
}

/** Removes one smokestack of the player. */
bool Fall_Drop(int client, FallKind kind)
{
	int entity = Fall_Entity(client, kind);
	s_iFallRef[client][kind] = 0;
	s_iFallRateOf[client][kind] = 0;
	s_bFallOn[client][kind] = false;
	if (entity == -1)
	{
		return false;
	}
	s_iFallOwner[entity] = 0;
	RemoveEntity(entity);
	return true;
}

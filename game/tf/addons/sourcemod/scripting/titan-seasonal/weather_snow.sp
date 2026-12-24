// titan-seasonal: the bigger flakes around each player (titantf/titan#1326),
// included by weather.sp. They fall together with TF2's own snowfall
// (snowfall.sp), whose flakes are too small and too grey to see by day.
//
// One env_smokestack for each player, high in front of them and sent to them
// only: white, slow, SNOWFLAKE_MAX flakes alive at the most, because every
// flake is gone after SNOWFLAKE_FALL units. That is a sixteenth of the snow this
// server had for years before titantf/titan#1131 (three of these for each player,
// about 2,400 flakes), and nothing is parented to a player: one timer moves the
// entity. The flakes start on a ring wide enough that none falls close to the
// eyes: there even a small one looks like a big lump. It never uses the particle
// system env_snow_light_001, a suspect of titantf/titan#900, gone from the code.
//
// The snow further off, from the sky down, is weather_snow_far.sp.
//
// The flakes stop (the entity stays) without open sky over the player, read
// SNOW_FLIP_CHECKS times so a doorway does not flicker, and while they are dead.
// The entity goes with the `snow` setting, the player, the map and the weather.
//
// Off unless titan_weather_snow is 1, and only where titan_weather_snowfall
// allows snow, so the off switch (snowwatch.sp) stops both.

#define SNOW_CHECK_SECONDS  0.2
#define SNOW_FLIP_CHECKS    5
#define SNOW_MOVE           16.0  // smaller moves are not sent
#define SNOW_SKY_GAP        8.0
#define SNOW_DEATH_FEIGN    32    // TF_DEATHFLAG_DEADRINGER: the spy is still alive

bool g_bSnowSkip[MAXPLAYERS + 1]; // leave the bigger flakes out for this player (an admin looks at a theme alone)

static ConVar s_cvSnow;          // titan_weather_snow
static ConVar s_cvSnowMax;       // titan_weather_snow_max
static bool s_bSnowFalling;      // it is on for this map
static Handle s_hSnowTimer;
static bool s_bSnowCapLogged;
static int s_iSnowRef[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... }; // each player's own smokestack
static int s_iSnowEntity[MAXPLAYERS + 1];   // ... and its index, for the transmit hook
static bool s_bSnowClient[MAXPLAYERS + 1];  // its flakes are falling
static float s_flSnowAt[MAXPLAYERS + 1][3];
static bool s_bSnowOutside[MAXPLAYERS + 1]; // the settled sky reading
static int s_iSnowFlip[MAXPLAYERS + 1];     // readings in a row against it; -1 = no reading yet

void Snow_Init()
{
	s_cvSnow = CreateConVar("titan_weather_snow", "0",
		"1 = bigger, slower flakes around each player as well (at most 150), where titan_weather_snowfall lets it snow (titantf/titan#1326). Goes off with it when players drop.",
		_, true, 0.0, true, 1.0);
	s_cvSnowMax = CreateConVar("titan_weather_snow_max", "32",
		"Most players with the bigger flakes at once (one entity each, sent to that player only).",
		_, true, 0.0, true, float(MAXPLAYERS));
	s_cvSnow.AddChangeHook(OnWeatherHolidayChanged);
	HookEvent("player_death", Event_SnowDeath);
	Snow_OnMapStart();
}

void Snow_OnMapStart()
{
	s_bSnowFalling = false; // a running timer stops itself unless the new map snows too
	s_bSnowCapLogged = false;
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		g_bSnowSkip[client] = false;
		s_iSnowRef[client] = INVALID_ENT_REFERENCE;
		s_iSnowEntity[client] = 0;
		s_bSnowClient[client] = false;
		s_iSnowFlip[client] = -1;
	}
	SnowFar_OnMapStart();
}

/** titan_weather_snow is on. */
bool Snow_Allowed()
{
	return s_cvSnow != null && s_cvSnow.BoolValue;
}

/** titan_weather_snow_max: players with the bigger flakes, near and far. */
int Snow_MaxPlayers()
{
	return s_cvSnowMax.IntValue;
}

/** The bigger flakes are on for this map. */
bool Snow_Falling()
{
	return s_bSnowFalling;
}

/** Turns this map's bigger flakes on or off (cheap when nothing changed). */
void Snow_SetFalling(bool on)
{
	if (on == s_bSnowFalling)
	{
		return;
	}
	s_bSnowFalling = on;
	if (on)
	{
		if (s_hSnowTimer == null) // the timer ends itself once the snow is off
		{
			s_hSnowTimer = CreateTimer(SNOW_CHECK_SECONDS, Timer_Snow, _, TIMER_REPEAT);
		}
		LogMessage("Weather: bigger flakes on (at most %d around each player, at most %d players)",
			SnowFlake_Most(SNOWFLAKE_RATE, SNOWFLAKE_SPEED, SNOWFLAKE_FALL), s_cvSnowMax.IntValue);
		return;
	}
	int gone = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		gone += Snow_Remove(client);
	}
	LogMessage("Weather: bigger flakes off (%d entities removed)", gone);
}

public Action Timer_Snow(Handle timer)
{
	if (!s_bSnowFalling)
	{
		s_hSnowTimer = null;
		return Plugin_Stop;
	}
	SnowFar_Pass();
	for (int client = 1; client <= MaxClients; client++)
	{
		Snow_Update(client);
		if (Seasonal_IsHuman(client) && g_bSnowSetting[client] && !g_bSnowSkip[client])
		{
			SnowFar_Update(client); // indoors and dead too: they see it outside
		}
	}
	return Plugin_Continue;
}

/** Starts, moves or stops this player's flakes to match the weather, their setting, life and sky. */
void Snow_Update(int client)
{
	if (!s_bSnowFalling || !Seasonal_IsHuman(client) || !g_bSnowSetting[client] || g_bSnowSkip[client])
	{
		Snow_Remove(client);
		return;
	}
	if (!IsPlayerAlive(client) || !Snow_Outside(client))
	{
		Snow_Emit(client, false);
		return;
	}
	float at[3];
	Snow_Spot(client, at);
	int entity = Snow_Entity(client);
	if (entity == -1)
	{
		entity = Snow_Create(client, at);
	}
	else if (GetVectorDistance(at, s_flSnowAt[client], true) > SNOW_MOVE * SNOW_MOVE)
	{
		s_flSnowAt[client] = at;
		TeleportEntity(entity, at, NULL_VECTOR, NULL_VECTOR);
	}
	Snow_Emit(client, true);
}

/** Open sky above the player's eyes, settled over SNOW_FLIP_CHECKS readings. */
static bool Snow_Outside(int client)
{
	float eye[3], skyZ;
	GetClientEyePosition(client, eye);
	bool open = Sky_IsOpenAbove(eye, MASK_SOLID_BRUSHONLY, skyZ);
	if (s_iSnowFlip[client] < 0)
	{
		s_bSnowOutside[client] = open;
	}
	s_iSnowFlip[client] = open == s_bSnowOutside[client] ? 0 : s_iSnowFlip[client] + 1;
	if (s_iSnowFlip[client] >= SNOW_FLIP_CHECKS)
	{
		s_bSnowOutside[client] = open;
		s_iSnowFlip[client] = 0;
	}
	return s_bSnowOutside[client];
}

/**
 * Where the flakes start: in front of the player and ahead of where they run,
 * else just in front, else over their head. The first spot they can see that
 * has open sky, so no flakes fall in the room behind the next wall.
 */
static void Snow_Spot(int client, float at[3])
{
	float eye[3], angles[3], velocity[3], ahead[2], skyZ;
	GetClientEyePosition(client, eye);
	GetClientEyeAngles(client, angles);
	GetEntPropVector(client, Prop_Data, "m_vecAbsVelocity", velocity);
	for (int step = 0; step < 3; step++)
	{
		at = eye;
		if (step < 2)
		{
			SnowFlake_Ahead(angles[1], velocity, step == 0, ahead);
			at[0] += ahead[0];
			at[1] += ahead[1];
			TR_TraceRayFilter(eye, at, MASK_SOLID_BRUSHONLY, RayType_EndPoint, Sky_TraceWorldOnly);
			if (TR_DidHit())
			{
				continue;
			}
		}
		skyZ = eye[2] + SNOWFLAKE_UP + SNOW_SKY_GAP;
		if (Sky_IsOpenAbove(at, MASK_SOLID_BRUSHONLY, skyZ))
		{
			break;
		}
	}
	at[2] = skyZ - eye[2] < SNOWFLAKE_UP + SNOW_SKY_GAP ? skyZ - SNOW_SKY_GAP : eye[2] + SNOWFLAKE_UP;
}

static int Snow_Entity(int client)
{
	int entity = EntRefToEntIndex(s_iSnowRef[client]);
	return entity > MaxClients && IsValidEntity(entity) ? entity : -1;
}

/** The player's own flakes, or -1 (the cap, no room for an entity). */
static int Snow_Create(int client, const float at[3])
{
	s_bSnowClient[client] = false;
	s_iSnowEntity[client] = 0;
	int max = s_cvSnowMax.IntValue, count = 0;
	for (int other = 1; other <= MaxClients; other++)
	{
		count += Snow_Entity(other) != -1 ? 1 : 0;
	}
	if (count >= max)
	{
		if (!s_bSnowCapLogged)
		{
			s_bSnowCapLogged = true;
			LogMessage("Weather: the bigger flakes are at their cap of %d players (titan_weather_snow_max)", max);
		}
		return -1;
	}
	int entity = Snow_Make(at, float(SNOWFLAKE_RATE), float(SNOWFLAKE_SPEED), float(SNOWFLAKE_FALL), SNOWFLAKE_SPREAD, SNOWFLAKE_DRIFT, SNOWFLAKE_SIZE, 1.0);
	if (entity == -1)
	{
		return -1;
	}
	SDKHook(entity, SDKHook_SetTransmit, Hook_SnowTransmit);
	s_iSnowRef[client] = EntIndexToEntRef(entity);
	s_iSnowEntity[client] = entity;
	s_flSnowAt[client] = at;
	return entity;
}

/**
 * One env_smokestack that snows down from `at`: `rate` flakes a second for
 * `fall` units each, from a ring of `spread` units, drifting at most `drift` a
 * second along x and y. -1 when there is no room for an entity.
 */
int Snow_Make(const float at[3], float rate, float speed, float fall, float spread, float drift, float size, float twist)
{
	int entity = Titan_CanSpawnEntity() ? CreateEntityByName("env_smokestack") : -1;
	if (entity <= MaxClients)
	{
		return -1;
	}
	DispatchKeyValueFloat(entity, "Rate", rate);
	DispatchKeyValueFloat(entity, "Speed", speed);
	DispatchKeyValueFloat(entity, "JetLength", fall);
	DispatchKeyValueFloat(entity, "BaseSpread", spread);
	DispatchKeyValueFloat(entity, "SpreadSpeed", drift);
	DispatchKeyValueFloat(entity, "StartSize", size);
	DispatchKeyValueFloat(entity, "EndSize", size);
	DispatchKeyValueFloat(entity, "Twist", twist);
	DispatchKeyValue(entity, "Roll", "60"); // each flake turns at its own pace, as TF2's own do
	DispatchKeyValue(entity, "RenderColor", "255 255 255");
	DispatchKeyValue(entity, "RenderAmt", "150");
	DispatchKeyValue(entity, "RenderMode", "18");
	DispatchKeyValue(entity, "SmokeMaterial", "particle/snow.vmt"); // a file of TF2 itself
	DispatchKeyValue(entity, "angles", "180 0 0"); // the jet goes down
	DispatchKeyValueVector(entity, "origin", at);
	if (!DispatchSpawn(entity))
	{
		RemoveEntity(entity);
		return -1;
	}
	ActivateEntity(entity);
	return entity;
}

public Action Hook_SnowTransmit(int entity, int viewer)
{
	return viewer > 0 && viewer <= MaxClients && s_iSnowEntity[viewer] == entity ? Plugin_Continue : Plugin_Handled;
}

/** Lets the player's flakes fall or stops new ones (those in the air finish). */
static void Snow_Emit(int client, bool on)
{
	int entity = Snow_Entity(client);
	if (entity != -1 && on != s_bSnowClient[client])
	{
		s_bSnowClient[client] = on;
		AcceptEntityInput(entity, on ? "TurnOn" : "TurnOff");
	}
}

/** Takes the player's flakes, near and far. Returns how many entities went. */
static int Snow_Remove(int client)
{
	int gone = SnowFar_Remove(client);
	int entity = Snow_Entity(client);
	s_iSnowRef[client] = INVALID_ENT_REFERENCE;
	s_iSnowEntity[client] = 0;
	s_bSnowClient[client] = false;
	if (entity == -1)
	{
		return gone;
	}
	RemoveEntity(entity);
	return gone + 1;
}

/** The index of a client effect in the EffectDispatch table (added when missing), or INVALID_STRING_INDEX. */
int Snow_EffectIndex(const char[] name)
{
	int table = FindStringTable("EffectDispatch");
	if (table == INVALID_STRING_TABLE)
	{
		return INVALID_STRING_INDEX;
	}
	int index = FindStringIndex(table, name);
	if (index == INVALID_STRING_INDEX && GetStringTableNumStrings(table) < GetStringTableMaxStrings(table))
	{
		bool locked = LockStringTables(false);
		AddToStringTable(table, name);
		LockStringTables(locked);
		index = FindStringIndex(table, name);
	}
	return index;
}

/** player_spawn: read the sky again at once. */
void Snow_OnSpawn(int client)
{
	if (client > 0 && client <= MaxClients)
	{
		s_iSnowFlip[client] = -1;
	}
}

public void Event_SnowDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client > 0 && !(event.GetInt("death_flags") & SNOW_DEATH_FEIGN))
	{
		Snow_Emit(client, false);
	}
}

void Snow_OnClientDisconnect(int client)
{
	Snow_Remove(client);
	s_iSnowFlip[client] = -1;
	g_bSnowSkip[client] = false;
}

// titan-seasonal: falling leaves, rain, fireflies, mist and dust (titantf/titan#1857),
// included before weather.sp. The numbers are in weather_fall_pure.sp.
//
// Built like the bigger flakes of weather_snow.sp: one env_smokestack for each
// player, over their head and sent to them only, never more than FALL_MOST pieces
// alive, and never at the same time as those flakes. It is no func_precipitation:
// one over a whole map crashed games (AttackonTeufort/AOT#94), and its rain has no
// limit.
//
// The pictures are TF2's own; the small files that name them come from our
// download server. A game that fetches no materials would show checkers, so its
// player gets nothing (Fall_HasFiles asks once a map).
//
// It stops under a roof, while the player is dead, with the `snow` setting off and
// in Low Performance Mode. The rain can be heard, softly, and softer indoors.
// titan_weather_fall 0 turns it off, and so does snowwatch.sp when players drop.

#define FALL_SECONDS     0.2
#define FALL_FLIPS       5      // readings of the sky in a row, so a doorway does not flicker
#define FALL_MOVE        16.0   // smaller moves are not sent
#define FALL_SOUND       "ambient/rain.wav" // TF2's own, it loops
#define FALL_LOUD        0.22
#define FALL_QUIET       0.08   // under a roof
#define FALL_ASKED       (1 << 0)
#define FALL_DOWNLOADS   (1 << 1) // cl_allowdownload
#define FALL_MATERIALS   (1 << 2) // cl_downloadfilter

static ConVar s_cvFall;          // titan_weather_fall
static ConVar s_cvFallMax;       // titan_weather_fall_max
static FallKind s_eFall = Fall_None;
static bool s_bFallReady[Fall_Count]; // its material is on this server and precached
static Handle s_hFallTimer;
static bool s_bFallCapLogged;
static int s_iFallRef[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... }; // each player's own smokestack
static int s_iFallEntity[MAXPLAYERS + 1];   // ... and its index, for the transmit hook
static bool s_bFallOn[MAXPLAYERS + 1];      // it is falling
static float s_flFallAt[MAXPLAYERS + 1][3];
static bool s_bFallOutside[MAXPLAYERS + 1]; // the settled sky reading
static int s_iFallFlip[MAXPLAYERS + 1] = { -1, ... }; // readings in a row against it; -1 = no reading yet
static int s_iFallFiles[MAXPLAYERS + 1];    // FALL_ASKED and what the game answered
static float s_flFallVolume[MAXPLAYERS + 1]; // of the rain they hear, 0 = none

void Fall_Init()
{
	s_cvFall = CreateConVar("titan_weather_fall", "1",
		"1 = leaves, rain, fireflies, mist and dust are around each player in the themes that have them, and rain with sm_weather rain (titantf/titan#1857). Goes off with the snow when players drop.",
		_, true, 0.0, true, 1.0);
	s_cvFallMax = CreateConVar("titan_weather_fall_max", "24",
		"Most players with leaves, rain, fireflies, mist or dust around them at once (one entity each, sent to that player only).",
		_, true, 0.0, true, float(MAXPLAYERS));
	s_cvFall.AddChangeHook(OnWeatherHolidayChanged);
	HookEvent("player_death", Event_FallDeath);
}

void Fall_OnMapStart()
{
	s_eFall = Fall_None; // a running timer stops itself unless something falls on the new map too
	s_bFallCapLogged = false;
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_iFallRef[client] = INVALID_ENT_REFERENCE;
		s_iFallEntity[client] = 0;
		s_bFallOn[client] = false;
		s_iFallFlip[client] = -1;
		s_iFallFiles[client] = 0;
		s_flFallVolume[client] = 0.0;
	}
	PrecacheSound(FALL_SOUND);
	char path[PLATFORM_MAX_PATH];
	for (int i = 1; i < view_as<int>(Fall_Count); i++)
	{
		Format(path, sizeof(path), "materials/%s", g_sFallMaterial[i]);
		AddFileToDownloadsTable(path);
		s_bFallReady[i] = Fall_Write(view_as<FallKind>(i), path) && PrecacheModel(g_sFallMaterial[i], true) > 0;
	}
}

/** The material file is on this server too, the same text as on the download server. */
static bool Fall_Write(FallKind kind, const char[] path)
{
	static const char folders[][] = { "materials", "materials/titan", "materials/titan/themes" };
	if (FileExists(path))
	{
		return true;
	}
	for (int i = 0; i < sizeof(folders); i++)
	{
		if (!DirExists(folders[i]))
		{
			CreateDirectory(folders[i], FPERM_U_READ | FPERM_U_WRITE | FPERM_U_EXEC | FPERM_G_READ | FPERM_G_EXEC | FPERM_O_READ | FPERM_O_EXEC);
		}
	}
	char text[384];
	Fall_MaterialText(kind, text, sizeof(text));
	File file = OpenFile(path, "wb");
	bool done = file != null && file.WriteString(text, false);
	delete file;
	if (!done)
	{
		LogError("Weather: cannot write %s, so no %s on this server", path, g_sFallNames[kind]);
	}
	return done;
}

/** This kind may fall on this server now. */
bool Fall_Can(FallKind kind)
{
	return kind != Fall_None && s_cvFall != null && s_cvFall.BoolValue && s_bFallReady[kind] && !SnowWatch_Blocked();
}

/** What is in the air in a theme, Fall_None for nothing. */
FallKind Fall_OfTheme(ThemeId theme)
{
	static const int extras[] = { 0, THEME_LEAVES, THEME_RAINS, THEME_FIREFLIES, THEME_MIST, THEME_DUST };
	for (int i = 1; i < sizeof(extras); i++)
	{
		if (Theme_Has(theme, extras[i]))
		{
			return view_as<FallKind>(i);
		}
	}
	return Fall_None;
}

/** What falls on this map, Fall_None for nothing. */
FallKind Fall_Now()
{
	return s_eFall;
}

/** Lets this kind fall on the map, or nothing (cheap when nothing changed). */
void Fall_Set(FallKind kind)
{
	if (kind == s_eFall)
	{
		return;
	}
	int gone = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		gone += Fall_Remove(client) ? 1 : 0;
	}
	FallKind before = s_eFall;
	s_eFall = kind;
	if (kind == Fall_None)
	{
		LogMessage("Weather: %s off (%d entities removed)", g_sFallNames[before], gone);
		return;
	}
	if (s_hFallTimer == null) // the timer ends itself once nothing falls
	{
		s_hFallTimer = CreateTimer(FALL_SECONDS, Timer_Fall, _, TIMER_REPEAT);
	}
	LogMessage("Weather: %s on (at most %d pieces around each player, at most %d players)",
		g_sFallNames[kind], Fall_Most(kind), s_cvFallMax.IntValue);
}

public Action Timer_Fall(Handle timer)
{
	if (s_eFall == Fall_None)
	{
		s_hFallTimer = null;
		return Plugin_Stop;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		Fall_Update(client);
	}
	return Plugin_Continue;
}

/** Starts, moves or stops what falls around this player to match the weather, their settings, life and sky. */
void Fall_Update(int client)
{
	if (s_eFall == Fall_None || !Seasonal_IsHuman(client) || !g_bSnowSetting[client] || g_bLowPerformance[client])
	{
		Fall_Remove(client);
		return;
	}
	bool outside = IsPlayerAlive(client) && Fall_Outside(client);
	Fall_Hear(client, s_eFall != Fall_Rain ? 0.0 : outside ? FALL_LOUD : FALL_QUIET);
	if (!outside || !Fall_HasFiles(client))
	{
		Fall_Emit(client, false);
		return;
	}
	float at[3];
	Fall_Spot(client, at);
	int entity = Fall_Entity(client);
	if (entity == -1)
	{
		Fall_Create(client, at);
	}
	else if (GetVectorDistance(at, s_flFallAt[client], true) > FALL_MOVE * FALL_MOVE)
	{
		s_flFallAt[client] = at;
		TeleportEntity(entity, at, NULL_VECTOR, NULL_VECTOR);
	}
	Fall_Emit(client, true);
}

/** The player's game fetches our materials. Asked once a map; no until it has answered. */
bool Fall_HasFiles(int client)
{
	if (s_iFallFiles[client] == 0)
	{
		s_iFallFiles[client] = FALL_ASKED;
		QueryClientConVar(client, "cl_allowdownload", Query_Fall);
		QueryClientConVar(client, "cl_downloadfilter", Query_Fall);
	}
	return s_iFallFiles[client] == (FALL_ASKED | FALL_DOWNLOADS | FALL_MATERIALS);
}

public void Query_Fall(QueryCookie cookie, int client, ConVarQueryResult result, const char[] cvarName, const char[] cvarValue)
{
	if (result == ConVarQuery_Okay && Fall_Fetches(cvarName, cvarValue))
	{
		s_iFallFiles[client] |= StrEqual(cvarName, "cl_allowdownload", false) ? FALL_DOWNLOADS : FALL_MATERIALS;
		Theme_SkyOwn(client); // now they may see a sky of our own
	}
}

/** The rain in the player's ears, only for them. */
static void Fall_Hear(int client, float volume)
{
	float now = s_flFallVolume[client];
	if (volume == now)
	{
		return;
	}
	s_flFallVolume[client] = volume;
	if (volume == 0.0)
	{
		StopSound(client, SNDCHAN_STATIC, FALL_SOUND);
		return;
	}
	EmitSoundToClient(client, FALL_SOUND, client, SNDCHAN_STATIC, SNDLEVEL_NORMAL, now == 0.0 ? SND_NOFLAGS : SND_CHANGEVOL, volume);
}

/** Open sky above the player's eyes, settled over FALL_FLIPS readings. */
static bool Fall_Outside(int client)
{
	float eye[3], skyZ;
	GetClientEyePosition(client, eye);
	bool open = Sky_IsOpenAbove(eye, MASK_SOLID_BRUSHONLY, skyZ);
	if (s_iFallFlip[client] < 0)
	{
		s_bFallOutside[client] = open;
	}
	s_iFallFlip[client] = open == s_bFallOutside[client] ? 0 : s_iFallFlip[client] + 1;
	if (s_iFallFlip[client] >= FALL_FLIPS)
	{
		s_bFallOutside[client] = open;
		s_iFallFlip[client] = 0;
	}
	return s_bFallOutside[client];
}

/**
 * Where it starts: in front of the player and ahead of where they run, else just
 * in front, else over their head. The first spot they can see that has open sky,
 * so nothing falls in the room behind the next wall.
 */
static void Fall_Spot(int client, float at[3])
{
	float eye[3], angles[3], velocity[3], ahead[2], skyZ;
	float up = g_flFallUp[s_eFall];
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
		skyZ = eye[2] + up + SNOW_SKY_GAP;
		if (Sky_IsOpenAbove(at, MASK_SOLID_BRUSHONLY, skyZ))
		{
			break;
		}
	}
	at[2] = skyZ - eye[2] < up + SNOW_SKY_GAP ? skyZ - SNOW_SKY_GAP : eye[2] + up;
}

static int Fall_Entity(int client)
{
	int entity = EntRefToEntIndex(s_iFallRef[client]);
	return entity > MaxClients && IsValidEntity(entity) ? entity : -1;
}

/** The player's own leaves or rain; none at the cap or without room for an entity. */
static void Fall_Create(int client, const float at[3])
{
	s_bFallOn[client] = false;
	s_iFallEntity[client] = 0;
	int max = s_cvFallMax.IntValue, count = 0;
	for (int other = 1; other <= MaxClients; other++)
	{
		count += Fall_Entity(other) != -1 ? 1 : 0;
	}
	if (count >= max)
	{
		if (!s_bFallCapLogged)
		{
			s_bFallCapLogged = true;
			LogMessage("Weather: %s at the cap of %d players (titan_weather_fall_max)", g_sFallNames[s_eFall], max);
		}
		return;
	}
	int entity = Titan_CanSpawnEntity() ? CreateEntityByName("env_smokestack") : -1;
	if (entity <= MaxClients)
	{
		return;
	}
	DispatchKeyValueInt(entity, "Rate", g_iFallRate[s_eFall]);
	DispatchKeyValueInt(entity, "Speed", g_iFallSpeed[s_eFall]);
	DispatchKeyValueInt(entity, "JetLength", g_iFallLength[s_eFall]);
	DispatchKeyValueFloat(entity, "BaseSpread", g_flFallSpread[s_eFall]);
	DispatchKeyValueFloat(entity, "SpreadSpeed", g_flFallDrift[s_eFall]);
	DispatchKeyValueFloat(entity, "StartSize", g_flFallSize[s_eFall]);
	DispatchKeyValueFloat(entity, "EndSize", g_flFallSize[s_eFall]);
	DispatchKeyValueInt(entity, "Roll", g_iFallRoll[s_eFall]);
	DispatchKeyValueInt(entity, "WindAngle", 45);
	DispatchKeyValueInt(entity, "WindSpeed", g_iFallWind[s_eFall]);
	DispatchKeyValue(entity, "RenderColor", g_sFallColor[s_eFall]);
	DispatchKeyValueInt(entity, "RenderAmt", g_iFallAlpha[s_eFall]);
	DispatchKeyValue(entity, "RenderMode", "18");
	DispatchKeyValue(entity, "SmokeMaterial", g_sFallMaterial[s_eFall]);
	DispatchKeyValue(entity, "angles", "180 0 0"); // the jet goes down
	DispatchKeyValueVector(entity, "origin", at);
	if (!DispatchSpawn(entity))
	{
		RemoveEntity(entity);
		return;
	}
	ActivateEntity(entity);
	SDKHook(entity, SDKHook_SetTransmit, Hook_FallTransmit);
	s_iFallRef[client] = EntIndexToEntRef(entity);
	s_iFallEntity[client] = entity;
	s_flFallAt[client] = at;
}

public Action Hook_FallTransmit(int entity, int viewer)
{
	return viewer > 0 && viewer <= MaxClients && s_iFallEntity[viewer] == entity ? Plugin_Continue : Plugin_Handled;
}

/** Lets it fall around the player or stops new pieces (those in the air finish). */
static void Fall_Emit(int client, bool on)
{
	int entity = Fall_Entity(client);
	if (entity != -1 && on != s_bFallOn[client])
	{
		s_bFallOn[client] = on;
		AcceptEntityInput(entity, on ? "TurnOn" : "TurnOff");
	}
}

static bool Fall_Remove(int client)
{
	if (Seasonal_IsHuman(client))
	{
		Fall_Hear(client, 0.0);
	}
	int entity = Fall_Entity(client);
	s_iFallRef[client] = INVALID_ENT_REFERENCE;
	s_iFallEntity[client] = 0;
	s_bFallOn[client] = false;
	if (entity == -1)
	{
		return false;
	}
	RemoveEntity(entity);
	return true;
}

/** player_spawn: read the sky again at once. */
void Fall_OnSpawn(int client)
{
	if (client > 0 && client <= MaxClients)
	{
		s_iFallFlip[client] = -1;
	}
}

public void Event_FallDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client > 0 && !(event.GetInt("death_flags") & SNOW_DEATH_FEIGN))
	{
		Fall_Emit(client, false);
	}
}

void Fall_OnClientDisconnect(int client)
{
	Fall_Remove(client);
	s_iFallFlip[client] = -1;
	s_iFallFiles[client] = 0;
	s_flFallVolume[client] = 0.0;
}

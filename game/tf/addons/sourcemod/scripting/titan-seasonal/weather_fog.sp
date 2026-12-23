// titan-seasonal: the weather looks and their fog (weather.sp,
// titantf/titan#1131, #1299; legacy CreateFog of titan/event/winter). Included
// before weather.sp. The fog of the map's theme (themes.sp, titantf/titan#330) is one
// more look, with its values from the table in themes_pure.sp.
//
// One fog controller of our own per look, set on players with `snow` on: the
// map's fog is never changed, so players with `snow` off keep the map's look,
// and turning it off, another weather or the end of the weather puts that look
// back. The fog is thin on purpose (at most 30% at any distance), so nobody can
// hide in it.
//
// The storm's lightning is the storm fog itself: every 25 to 55 seconds its
// colour glides a little brighter over 1.2 s and back over 1.2 s (the client
// blends, the server only sends the two colours). At 30% density the picture
// brightens by under a tenth, far below what counts as a flash (photosensitive
// players), and there is no white screen, light change, strobe or sound.

#define FOG_NONE_NAME   "titan_map_fog"  // the map's own fog when it had no name, or our controller without fog
#define FOG_GONE_NAME   "titan_old_fog"  // ours, on its way out

#define LIGHTNING_GAP_MIN   25.0
#define LIGHTNING_GAP_MAX   55.0
#define LIGHTNING_BLEND     1.2 // seconds up, and seconds down again
#define LIGHTNING_HOLD      1.6 // from the start of the rise to the start of the fall

enum WeatherType
{
	Weather_None = 0,
	Weather_Rain,
	Weather_Snow,
	Weather_Ash,
	Weather_Fog,
	Weather_Storm,
	Weather_Theme, // not a weather of its own: the fog of the map's theme
	Weather_TypeCount
}

stock const char g_sWeatherNames[][] = { "none", "rain", "snow", "ash", "fog", "storm", "theme" };

// The fog of each look ("" = none). Snow's is the Christmas fog, only up at Christmas (Weather_FogWanted).
static const char s_sFogName[][] = { "", "", "titan_snow_fog", "titan_ash_fog", "titan_weather_fog", "titan_storm_fog", "titan_theme_fog" };
static const char s_sFogColor[][] = { "", "", "221 249 241", "104 94 86", "190 198 204", "92 100 112", "" };
static const float s_flFogStart[] = { 0.0, 0.0, -100.0, 100.0, 0.0, 100.0, 0.0 };
static const float s_flFogEnd[] = { 0.0, 0.0, 500.0, 1800.0, 1500.0, 1800.0, 0.0 };
static const float s_flFogDensity[] = { 0.0, 0.0, 0.10, 0.28, 0.30, 0.30, 0.0 };
static const int s_iStormColor[4] = { 92, 100, 112, 255 };
static const int s_iLightningColor[4] = { 170, 182, 200, 255 };

static WeatherType s_eFogLook = Weather_None;  // the look whose fog players with `snow` on have
static bool s_bFogGiven[MAXPLAYERS + 1];       // this player got a fog of ours on this map
static Handle s_hLightning;                    // the storm's next step (one-shot timers, one at a time)

void Fog_OnMapStart()
{
	// The map change removed the controllers and stopped the timer.
	s_eFogLook = Weather_None;
	s_hLightning = null;
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_bFogGiven[client] = false;
	}
}

void Fog_OnClientDisconnect(int client)
{
	s_bFogGiven[client] = false;
}

/** The look whose fog is up on this map (Weather_None = no fog of ours). */
WeatherType Fog_Look()
{
	return s_eFogLook;
}

/** The env_fog_controller named `name`, or -1. */
static int Fog_Find(const char[] name)
{
	char target[64];
	int fog = -1;
	while ((fog = FindEntityByClassname(fog, "env_fog_controller")) != -1)
	{
		GetEntPropString(fog, Prop_Data, "m_iName", target, sizeof(target));
		if (StrEqual(target, name))
		{
			return fog;
		}
	}
	return -1;
}

/** A name of our own weather fogs (never the map's fog). */
static bool Fog_IsOurs(const char[] name)
{
	if (StrEqual(name, FOG_GONE_NAME))
	{
		return true;
	}
	for (int i = 0; i < sizeof(s_sFogName); i++)
	{
		if (s_sFogName[i][0] != '\0' && StrEqual(name, s_sFogName[i]))
		{
			return true;
		}
	}
	return false;
}

/** The colour ("r g b") and the numbers of a look's fog. */
static void Fog_Values(WeatherType look, char[] color, int maxlen, float &start, float &end, float &density)
{
	if (look == Weather_Theme)
	{
		ThemeId theme = Theme_Current();
		Format(color, maxlen, "%d %d %d", g_iThemeFogColor[theme][0], g_iThemeFogColor[theme][1], g_iThemeFogColor[theme][2]);
		start = g_flThemeFogStart[theme];
		end = g_flThemeFogEnd[theme];
		density = g_flThemeFogDensity[theme];
		return;
	}
	strcopy(color, maxlen, s_sFogColor[look]);
	start = s_flFogStart[look];
	end = s_flFogEnd[look];
	density = s_flFogDensity[look];
}

/** The controller of a look, made when missing (Weather_None: one without fog), or -1 when it cannot be made. */
static int Fog_Controller(WeatherType look)
{
	char name[32];
	strcopy(name, sizeof(name), look == Weather_None ? FOG_NONE_NAME : s_sFogName[look]);
	int fog = Fog_Find(name);
	if (fog != -1 || !Titan_CanSpawnEntity())
	{
		return fog;
	}
	fog = CreateEntityByName("env_fog_controller");
	if (fog <= MaxClients)
	{
		return -1;
	}
	DispatchKeyValue(fog, "targetname", name);
	DispatchKeyValue(fog, "fogenable", look == Weather_None ? "0" : "1");
	if (look != Weather_None)
	{
		char color[16];
		float start, end, density;
		Fog_Values(look, color, sizeof(color), start, end, density);
		DispatchKeyValue(fog, "fogblend", "0");
		DispatchKeyValue(fog, "fogcolor", color);
		DispatchKeyValue(fog, "fogcolor2", color);
		DispatchKeyValueFloat(fog, "fogstart", start);
		DispatchKeyValueFloat(fog, "fogend", end);
		DispatchKeyValueFloat(fog, "fogmaxdensity", density);
		DispatchKeyValueFloat(fog, "foglerptime", LIGHTNING_BLEND);
	}
	DispatchSpawn(fog);
	if (look != Weather_None)
	{
		AcceptEntityInput(fog, "TurnOn");
	}
	return fog;
}

/**
 * Puts up the fog of `look` for every player with `snow` on and takes the last
 * one down (cheap when nothing changed; a look without fog gives everyone the
 * map's own back). False when it could not be made: the last one stays.
 */
bool Fog_Set(WeatherType look)
{
	if (s_sFogName[look][0] == '\0')
	{
		look = Weather_None;
	}
	if (look == s_eFogLook && (look == Weather_None || Fog_Find(s_sFogName[look]) != -1))
	{
		return true;
	}
	if (look != Weather_None && Fog_Controller(look) == -1)
	{
		LogMessage("Weather: no room for entities, no %s fog on this map", g_sWeatherNames[look]);
		return false;
	}
	WeatherType before = s_eFogLook;
	s_eFogLook = look;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Seasonal_IsHuman(client))
		{
			Fog_Apply(client);
		}
	}
	int old = before == Weather_None || before == look ? -1 : Fog_Find(s_sFogName[before]);
	if (old != -1)
	{
		// Removed at the end of the frame: renamed first, so nothing finds it again until then.
		DispatchKeyValue(old, "targetname", FOG_GONE_NAME);
		RemoveEntity(old);
	}
	if (look == Weather_None)
	{
		LogMessage("Weather: %s fog off, the map's own fog is back", g_sWeatherNames[before]);
		return true;
	}
	char color[16];
	float start, end, density;
	Fog_Values(look, color, sizeof(color), start, end, density);
	LogMessage("Weather: %s fog on (%s, density %.2f%s)", g_sWeatherNames[look], s_sFogName[look], density,
		look == Weather_Storm ? ", soft lightning every 25 to 55 s" : "");
	if (look == Weather_Storm && s_hLightning == null)
	{
		Lightning_Wait();
	}
	return true;
}

/** Gives the player the fog of the weather, or the map's own back (`snow` off or no fog up). */
void Fog_Apply(int client)
{
	Theme_SkyFog(client);
	if (s_eFogLook == Weather_None || !g_bSnowSetting[client])
	{
		Fog_Restore(client);
		return;
	}
	if (Fog_Controller(s_eFogLook) == -1)
	{
		return;
	}
	s_bFogGiven[client] = true;
	SetVariantString(s_sFogName[s_eFogLook]);
	AcceptEntityInput(client, "SetFogController");
}

/**
 * Puts the map's own fog back on the player: the map's master controller (the
 * one players start with), named for the input when it has no name, or a
 * controller without fog when the map has none.
 */
static void Fog_Restore(int client)
{
	if (!s_bFogGiven[client])
	{
		return; // never had a fog of ours on this map
	}
	s_bFogGiven[client] = false;
	char target[64];
	int named = Fog_Find(FOG_NONE_NAME);
	int mapFog = named;
	bool master = false;
	int fog = -1;
	while (named == -1 && (fog = FindEntityByClassname(fog, "env_fog_controller")) != -1)
	{
		GetEntPropString(fog, Prop_Data, "m_iName", target, sizeof(target));
		if (Fog_IsOurs(target))
		{
			continue;
		}
		// The game's pick: the first with the Master flag, else the first one.
		bool isMaster = (GetEntProp(fog, Prop_Data, "m_spawnflags") & 1) != 0;
		if (mapFog == -1 || (isMaster && !master))
		{
			mapFog = fog;
			master = isMaster;
		}
	}
	if (mapFog == -1)
	{
		mapFog = Fog_Controller(Weather_None);
		if (mapFog == -1)
		{
			return;
		}
	}
	GetEntPropString(mapFog, Prop_Data, "m_iName", target, sizeof(target));
	if (target[0] == '\0')
	{
		// Unnamed, so no map logic can target it: a name is safe to add.
		DispatchKeyValue(mapFog, "targetname", FOG_NONE_NAME);
		strcopy(target, sizeof(target), FOG_NONE_NAME);
	}
	SetVariantString(target);
	AcceptEntityInput(client, "SetFogController");
}

/** The storm's next lightning, at a random time. */
static void Lightning_Wait()
{
	s_hLightning = CreateTimer(GetRandomFloat(LIGHTNING_GAP_MIN, LIGHTNING_GAP_MAX), Timer_LightningRise, _, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_LightningRise(Handle timer)
{
	s_hLightning = null;
	if (Lightning_Blend(s_iLightningColor))
	{
		s_hLightning = CreateTimer(LIGHTNING_HOLD, Timer_LightningFall, _, TIMER_FLAG_NO_MAPCHANGE);
	}
	return Plugin_Stop;
}

public Action Timer_LightningFall(Handle timer)
{
	s_hLightning = null;
	if (Lightning_Blend(s_iStormColor))
	{
		Lightning_Wait();
	}
	return Plugin_Stop;
}

/** The storm fog glides to `color` over LIGHTNING_BLEND seconds. False when the storm is over: the timers end. */
static bool Lightning_Blend(const int color[4])
{
	int fog = s_eFogLook == Weather_Storm ? Fog_Find(s_sFogName[Weather_Storm]) : -1;
	if (fog == -1)
	{
		return false;
	}
	// The controller never sets its distance targets itself, so they are given with every blend.
	SetVariantFloat(s_flFogStart[Weather_Storm]);
	AcceptEntityInput(fog, "SetStartDistLerpTo");
	SetVariantFloat(s_flFogEnd[Weather_Storm]);
	AcceptEntityInput(fog, "SetEndDistLerpTo");
	SetVariantColor(color);
	AcceptEntityInput(fog, "SetColorLerpTo");
	AcceptEntityInput(fog, "StartFogTransition");
	return true;
}

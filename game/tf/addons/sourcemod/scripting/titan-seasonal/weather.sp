// titan-seasonal: the weather (titantf/titan#1131). Replaces the per-player
// winter snow of winter.sp (legacy titan/event/winter/snow/*).
//
// The old snow cost the server every tick: each living player got three
// env_smokestack flakes and a snow-dust smokestack parented to them (four
// edicts per player, removed and made again on every spawn), each with its own
// SDKHooks SetTransmit hook so only its owner saw it (four hooks x players x
// viewers, every tick: over 100k plugin calls a second on a full server), plus
// a repeating 0.25 s timer tracing up from every player to dim the flakes
// indoors.
//
// Now one func_precipitation per map covers the map's world bounds (the world
// model, origin 0 0 0). The TF2 client draws it on its own, only within
// r_RainRadius of the player and only under open sky (it traces up to the sky
// before it emits a particle), so indoors stays dry with no server work and no
// per-tick or per-player code. Precipitation types are the client's 0 rain,
// 1 snow and 2 ash only: 3 (snowfall) is one client-wide manager that any
// precipitation entity takes down when it goes (the client crash of
// TF2-Weather) and 4 and up have no client material. Maps with precipitation
// of their own keep theirs and get none from us. A round restart removes
// runtime entities, so every round start checks it is still there.
//
// The `snow` setting (!snow, the settings menu and the website,
// titantf/titan#558) hides it per player: only while a player in game has it
// off, the one entity gets a SetTransmit hook and is not sent to them; with
// everyone on there is no hook at all. The fog of a look is a controller of our
// own set on players with `snow` on, and the storm's soft lightning is that fog
// growing a little brighter for a moment (weather_fog.sp, titantf/titan#1299).
//
// The weather of the map, first to last: an admin's `sm_weather` (this map), a
// Weather Machine (TitanSeasonal_StartWeather of titan-consumables,
// titantf/titan#1064, #1299: snow, ash, fog or a storm until the map ends, any
// time of year), Christmas (snow and fog). A theme per map
// (titantf/titan#330) would go between the last two, in Weather_Wanted.
//
// Off by default since AttackonTeufort/AOT#94: on big maps (ctf_2fort,
// mvm_coaltown, AOT maps) the map-wide func_precipitation crashed TF2 clients
// about 25 s after they joined ("CUtlLinkedList overflow! (exhausted index
// range)"; the server sees only "timed out"). titan_weather_precipitation 1
// brings it back for testing; the Christmas fog is not affected. Snow falls
// instead as a particle system on each player's own view (weather_snow.sp,
// titantf/titan#1326, titan_weather_snow); rain has no particle version and
// needs the precipitation, and ash is a haze without its flakes.

#define WEATHER_NAME   "titan_weather"

// func_precipitation preciptype of each WeatherType (never 3 or more, see above; "" = none).
static const char g_sWeatherPrecip[][] = { "", "0", "1", "2", "", "" };
// renderamt: the client emits amt / 255 * 0.001 particles per square unit a
// second, only in the box around the player (a mapper's default is 100).
static const char g_sWeatherAmount[][] = { "", "90", "80", "60", "", "" };
static const char g_sWeatherColor[][] = { "", "100 100 100", "255 255 255", "255 255 255", "", "" };
// What a Weather Machine may set (never rain, none or auto).
static const bool g_bWeatherItem[] = { false, false, true, true, true, true };

#define WEATHER_USAGE  "sm_weather <none|rain|snow|ash|fog|storm|auto>"

static int s_iWeatherRef = INVALID_ENT_REFERENCE;
static WeatherType s_eWeatherType = Weather_None; // the type of s_iWeatherRef
static bool s_bWeatherOverride;                   // sm_weather or a Weather Machine set this map's weather
static WeatherType s_eWeatherOverride = Weather_None;
static bool s_bWeatherAdmin;                      // ... and it was sm_weather: a Weather Machine cannot change it
static bool s_bWeatherHooked;                     // the transmit hook is on (someone has `snow` off)
static bool s_bMapWeather;                        // the map has precipitation of its own
static ConVar s_cvWeatherPrecip;                  // titan_weather_precipitation (AttackonTeufort/AOT#94)

void Weather_Init()
{
	static const char aliases[][] = { "sm_snow", "sm_hidesnow", "sm_togglesnow", "sm_fog", "sm_hidefog", "sm_togglefog" };
	for (int i = 0; i < sizeof(aliases); i++)
	{
		RegConsoleCmd(aliases[i], Command_SnowFog, "Toggle snow and fog");
	}
	s_cvWeatherPrecip = CreateConVar("titan_weather_precipitation", "0",
		"1 = our map-wide func_precipitation (snow, rain, ash) may be made. Off: it crashes TF2 clients on big maps (AttackonTeufort/AOT#94).",
		_, true, 0.0, true, 1.0);
	s_cvWeatherPrecip.AddChangeHook(OnWeatherHolidayChanged);
	Snow_Init();
	RegAdminCmd("sm_weather", Command_Weather, ADMFLAG_CONFIG, "Set this map's weather: sm_weather <none|rain|snow|ash|fog|storm|auto>");
	HookEvent("player_spawn", Event_WeatherSpawn);
	HookEvent("teamplay_round_start", Event_WeatherRoundStart, EventHookMode_PostNoCopy);
	if (g_cvForceHoliday != null)
	{
		g_cvForceHoliday.AddChangeHook(OnWeatherHolidayChanged); // after the calendar's own hook
	}
}

void Weather_OnMapStart()
{
	// The map change removed the entity; sm_weather and a Weather Machine last until the map ends.
	s_iWeatherRef = INVALID_ENT_REFERENCE;
	s_eWeatherType = Weather_None;
	s_bWeatherHooked = false;
	s_bWeatherOverride = false;
	s_eWeatherOverride = Weather_None;
	s_bWeatherAdmin = false;
	s_bMapWeather = false;
	Fog_OnMapStart();
	Snow_OnMapStart();
}

/** Plugin unload: the precipitation and our fog go, players get the map's fog back. */
void Weather_OnPluginEnd()
{
	Snow_SetFalling(false);
	Weather_Remove();
	Fog_Set(Weather_None);
}

public void OnWeatherHolidayChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	Weather_Refresh();
}

public void Event_WeatherRoundStart(Event event, const char[] name, bool dontBroadcast)
{
	Weather_Refresh();
}

/** The weather this map should have. */
static WeatherType Weather_Wanted()
{
	if (s_bWeatherOverride)
	{
		return s_eWeatherOverride;
	}
	return Holiday_Active(Holiday_Christmas) ? Weather_Snow : Weather_None;
}

/** The look whose fog this map should have: Christmas has its own, snow at another time of year has none. */
static WeatherType Weather_FogWanted()
{
	bool christmas = Holiday_Active(Holiday_Christmas);
	if (!s_bWeatherOverride || s_bMapWeather || s_eWeatherOverride == Weather_Snow)
	{
		return christmas ? Weather_Snow : Weather_None;
	}
	return s_eWeatherOverride;
}

/** Our precipitation entity, or -1. */
static int Weather_Entity()
{
	int entity = EntRefToEntIndex(s_iWeatherRef);
	return entity > MaxClients && IsValidEntity(entity) ? entity : -1;
}

/** A func_precipitation other than `ours` (the map's own weather). */
static bool Weather_MapHasOwn(int ours)
{
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "func_precipitation")) != -1)
	{
		if (entity != ours)
		{
			return true;
		}
	}
	return false;
}

/** Puts up, swaps or takes down the fog, snow and precipitation to match the wanted weather (cheap when nothing changed). */
void Weather_Refresh()
{
	int entity = Weather_Entity();
	WeatherType wanted = Weather_Wanted();
	s_bMapWeather = Weather_MapHasOwn(entity);
	if (s_bMapWeather)
	{
		wanted = Weather_None;
	}
	Fog_Set(Weather_FogWanted());
	// Snow is the per-player particle snow unless the map-wide precipitation is back on for testing.
	bool precip = s_cvWeatherPrecip != null && s_cvWeatherPrecip.BoolValue;
	Snow_SetFalling(wanted == Weather_Snow && !precip && Snow_Allowed());
	if (!precip || g_sWeatherPrecip[wanted][0] == '\0') // fog and storm are fog only
	{
		wanted = Weather_None;
	}
	if (wanted == (entity == -1 ? Weather_None : s_eWeatherType))
	{
		return;
	}
	Weather_Remove();
	if (wanted != Weather_None)
	{
		Weather_Create(wanted);
	}
}

static void Weather_Remove()
{
	int entity = Weather_Entity();
	if (entity != -1)
	{
		RemoveEntity(entity);
		LogMessage("Weather: %s off", g_sWeatherNames[s_eWeatherType]);
	}
	s_iWeatherRef = INVALID_ENT_REFERENCE;
	s_eWeatherType = Weather_None;
	s_bWeatherHooked = false;
}

static void Weather_Create(WeatherType type)
{
	if (!Titan_CanSpawnEntity())
	{
		LogMessage("Weather: no room for entities, no %s on this map", g_sWeatherNames[type]);
		return;
	}
	// The world model ("maps/<map>.bsp", workshop maps included): its bounds are the world's.
	char model[PLATFORM_MAX_PATH];
	GetEntPropString(0, Prop_Data, "m_ModelName", model, sizeof(model));
	if (model[0] == '\0')
	{
		char map[PLATFORM_MAX_PATH];
		GetCurrentMap(map, sizeof(map));
		Format(model, sizeof(model), "maps/%s.bsp", map);
	}
	if (!IsModelPrecached(model)) // SetModel on a model that is not precached stops the server
	{
		LogError("Weather: the world model %s is not precached, no %s", model, g_sWeatherNames[type]);
		return;
	}
	int entity = CreateEntityByName("func_precipitation");
	if (entity <= MaxClients)
	{
		return;
	}
	DispatchKeyValue(entity, "targetname", WEATHER_NAME);
	DispatchKeyValue(entity, "model", model);
	DispatchKeyValue(entity, "preciptype", g_sWeatherPrecip[type]);
	DispatchKeyValue(entity, "renderamt", g_sWeatherAmount[type]);
	DispatchKeyValue(entity, "rendercolor", g_sWeatherColor[type]);
	if (!DispatchSpawn(entity))
	{
		return;
	}
	ActivateEntity(entity);
	// The world's real bounds, relative to the origin (0 0 0): the same as the
	// world model's, set again in case Spawn left others.
	float mins[3], maxs[3];
	GetEntPropVector(0, Prop_Data, "m_WorldMins", mins);
	GetEntPropVector(0, Prop_Data, "m_WorldMaxs", maxs);
	SetEntPropVector(entity, Prop_Send, "m_vecMins", mins);
	SetEntPropVector(entity, Prop_Send, "m_vecMaxs", maxs);
	s_iWeatherRef = EntIndexToEntRef(entity);
	s_eWeatherType = type;
	s_bWeatherHooked = false;
	Weather_UpdateTransmit(0);
	LogMessage("Weather: %s on (one func_precipitation #%d over %.0f %.0f %.0f to %.0f %.0f %.0f)",
		g_sWeatherNames[type], entity, mins[0], mins[1], mins[2], maxs[0], maxs[1], maxs[2]);
}

/**
 * The transmit hook is on only while a player in game (other than `leaving`,
 * who is disconnecting) has `snow` off.
 */
static void Weather_UpdateTransmit(int leaving)
{
	int entity = Weather_Entity();
	if (entity == -1)
	{
		return;
	}
	bool hide = false;
	for (int client = 1; client <= MaxClients && !hide; client++)
	{
		hide = client != leaving && !g_bSnowSetting[client] && Seasonal_IsHuman(client);
	}
	if (hide == s_bWeatherHooked)
	{
		return;
	}
	s_bWeatherHooked = hide;
	if (hide)
	{
		Weather_NotAlways(entity);
		SDKHook(entity, SDKHook_SetTransmit, Hook_WeatherTransmit);
	}
	else
	{
		// The engine flags it always-sent again on its own.
		SDKUnhook(entity, SDKHook_SetTransmit, Hook_WeatherTransmit);
	}
}

/** Precipitation is flagged always-sent, which skips the transmit hook. */
static void Weather_NotAlways(int entity)
{
	int flags = GetEdictFlags(entity);
	if (flags & FL_EDICT_ALWAYS)
	{
		SetEdictFlags(entity, flags ^ FL_EDICT_ALWAYS);
	}
}

public Action Hook_WeatherTransmit(int entity, int viewer)
{
	Weather_NotAlways(entity);
	return viewer > 0 && viewer <= MaxClients && !g_bSnowSetting[viewer] ? Plugin_Handled : Plugin_Continue;
}

void Weather_OnClientDisconnect(int client)
{
	Snow_OnClientDisconnect(client);
	Fog_OnClientDisconnect(client);
	Weather_UpdateTransmit(client);
}

/** Our snow falls on this map (Christmas, a Weather Machine or sm_weather snow). */
static bool Weather_Snowing()
{
	return Snow_Falling() || (s_eWeatherType == Weather_Snow && Weather_Entity() != -1);
}

/** The player's `snow` setting changed (command, settings menu or website): show or hide it now. */
void Weather_ApplySetting(int client)
{
	Weather_UpdateTransmit(0);
	Snow_Update(client);
	if (Seasonal_IsHuman(client))
	{
		Fog_Apply(client);
	}
}

/** The weather on this map right now: snow, our precipitation, or the look of the fog. */
static WeatherType Weather_Current()
{
	if (Weather_Snowing())
	{
		return Weather_Snow;
	}
	if (Weather_Entity() != -1)
	{
		return s_eWeatherType;
	}
	return Fog_Look() == Weather_Snow ? Weather_None : Fog_Look(); // the Christmas fog alone is no weather
}

/** A look by the name a Weather Machine sends; Weather_None for anything it may not set. */
static WeatherType Weather_ItemLook()
{
	char name[16];
	GetNativeString(1, name, sizeof(name));
	for (int i = 0; i < view_as<int>(Weather_TypeCount); i++)
	{
		if (g_bWeatherItem[i] && StrEqual(name, g_sWeatherNames[i]))
		{
			return view_as<WeatherType>(i);
		}
	}
	return Weather_None;
}

/** A Weather Machine may set `look` now: an allowed look, not on yet, no weather of the map's own and none set by an admin. */
static bool Weather_ItemCan(WeatherType look)
{
	return look != Weather_None && look != Weather_Current() && !s_bWeatherAdmin && !Weather_MapHasOwn(Weather_Entity())
		&& (look != Weather_Snow || Snow_Allowed() || s_cvWeatherPrecip.BoolValue);
}

/** Native TitanSeasonal_CanStartWeather(look): what the Weather Machine's menu offers. */
public any Native_CanStartWeather(Handle plugin, int numParams)
{
	return Weather_ItemCan(Weather_ItemLook());
}

/** Native TitanSeasonal_StartWeather(look): a Weather Machine. False (the item is refunded) leaves the weather as it was. */
public any Native_StartWeather(Handle plugin, int numParams)
{
	WeatherType look = Weather_ItemLook();
	if (!Weather_ItemCan(look))
	{
		return false;
	}
	bool hadOverride = s_bWeatherOverride;
	WeatherType had = s_eWeatherOverride;
	s_bWeatherOverride = true;
	s_eWeatherOverride = look;
	Weather_Refresh();
	if (Weather_Current() != look)
	{
		s_bWeatherOverride = hadOverride;
		s_eWeatherOverride = had;
		Weather_Refresh();
		return false;
	}
	return true;
}

/** player_spawn: a respawn resets the player's fog to the map's, so players with `snow` on get the weather's fog back. */
public void Event_WeatherSpawn(Event event, const char[] name, bool dontBroadcast)
{
	Snow_OnSpawn(GetClientOfUserId(event.GetInt("userid")));
	if (Fog_Look() != Weather_None)
	{
		RequestFrame(Frame_WeatherSpawn, event.GetInt("userid"));
	}
}

public void Frame_WeatherSpawn(any userid)
{
	int client = GetClientOfUserId(userid);
	if (Fog_Look() != Weather_None && Seasonal_IsHuman(client) && g_bSnowSetting[client] && IsPlayerAlive(client))
	{
		Fog_Apply(client);
	}
}

public Action Command_SnowFog(int client, int args)
{
	if (client == 0)
	{
		Seasonal_Reply(client, "This command can only be run by players.");
		return Plugin_Handled;
	}
	g_bSnowSetting[client] = !g_bSnowSetting[client];
	if (g_bApi)
	{
		TitanAPI_SetSetting(client, "snow", g_bSnowSetting[client] ? 1 : 0);
	}
	if (!g_bSnowSetting[client])
	{
		Seasonal_Reply(client, "Snow and fog are now hidden. Type !snow to show them again.");
	}
	else if (Weather_Current() != Weather_None || Fog_Look() != Weather_None)
	{
		Seasonal_Reply(client, "Snow and fog are now visible.");
	}
	else
	{
		Seasonal_Reply(client, "Snow and fog are on. This map has neither right now.");
	}
	Weather_ApplySetting(client);
	return Plugin_Handled;
}

/** sm_weather <none|rain|snow|ash|fog|storm|auto>: this map's weather until it ends (auto = back to the calendar). */
public Action Command_Weather(int client, int args)
{
	if (args < 1)
	{
		Seasonal_Reply(client, "Weather: %s. Usage: %s", g_sWeatherNames[Weather_Current()], WEATHER_USAGE);
		return Plugin_Handled;
	}
	char arg[16];
	GetCmdArg(1, arg, sizeof(arg));
	if (StrEqual(arg, "auto", false))
	{
		s_bWeatherOverride = false;
		s_bWeatherAdmin = false;
	}
	else
	{
		int found = -1;
		for (int i = 0; i < view_as<int>(Weather_TypeCount) && found == -1; i++)
		{
			if (StrEqual(arg, g_sWeatherNames[i], false))
			{
				found = i;
			}
		}
		if (found == -1)
		{
			Seasonal_Reply(client, "Unknown weather \"%s\". Usage: %s", arg, WEATHER_USAGE);
			return Plugin_Handled;
		}
		s_bWeatherOverride = true;
		s_bWeatherAdmin = true;
		s_eWeatherOverride = view_as<WeatherType>(found);
	}
	Weather_Refresh();
	LogAction(client, -1, "\"%L\" set the weather to %s", client, arg);
	if (s_bMapWeather)
	{
		Seasonal_Reply(client, "This map has weather of its own, so it keeps it.");
		return Plugin_Handled;
	}
	if (Snow_Falling())
	{
		Seasonal_Reply(client, "Weather is now snow (particle snow on each player's view).");
		return Plugin_Handled;
	}
	if (Weather_Current() != Weather_Wanted())
	{
		Seasonal_Reply(client, "That weather could not start. Rain and the map-wide snow need titan_weather_precipitation 1 (off: AttackonTeufort/AOT#94); snow needs titan_weather_snow 1.");
		return Plugin_Handled;
	}
	Seasonal_Reply(client, "Weather is now %s.%s", g_sWeatherNames[Weather_Current()],
		Weather_Current() == Weather_Storm ? " Thin fog, and a soft glow of lightning every 25 to 55 seconds." : "");
	return Plugin_Handled;
}

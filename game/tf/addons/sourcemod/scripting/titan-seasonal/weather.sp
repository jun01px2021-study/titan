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
// Now the snow is TF2's own snowfall, a few func_precipitation boxes over the
// open ground of the map (snowfall.sp, titantf/titan#1326): the client draws at
// most 500 flakes, close around a player who stands in the snow. With
// titan_weather_snow on, bigger flakes fall in front of each player too
// (weather_snow.sp) and further off from the sky down (weather_snow_far.sp). Maps with precipitation of their own keep theirs and get
// none from us. A round restart removes runtime entities, so every round start
// checks they are still there.
//
// The `snow` setting (!snow, the settings menu and the website,
// titantf/titan#558) hides it per player: only while a player in game has it
// off, the boxes get a SetTransmit hook and are not sent to them; with
// everyone on there is no hook at all. The fog of a look is a controller of our
// own set on players with `snow` on, and the storm's soft lightning is that fog
// growing a little brighter for a moment (weather_fog.sp, titantf/titan#1299).
//
// The weather of the map, first to last: an admin's `sm_weather` (this map), a
// Weather Machine (TitanSeasonal_StartWeather of titan-consumables,
// titantf/titan#1064, #1299: snow, ash, fog or a storm until the map ends, any
// time of year), the fog of the map's theme (themes.sp, titantf/titan#330: the
// night of New Year's Eve), Christmas (snow and fog).
//
// Snow is off unless titan_weather_snowfall is on, and turns itself off when
// players drop together (snowwatch.sp). The two kinds before it are gone from
// the code: one map-wide func_precipitation crashed TF2 clients on big maps
// (AttackonTeufort/AOT#94), and the particle system on each player's view is
// the suspect of titantf/titan#900. Rain has only the unlimited client type there, so ours, the
// leaves, the fireflies, the mist and the dust are a small cloud around each player
// (weather_fall.sp, titantf/titan#1857): in the themes that have them, and with sm_weather rain. Ash is a haze without flakes.

// What a Weather Machine may set (never rain, none or auto).
static const bool g_bWeatherItem[] = { false, false, true, true, true, true, false };

#define WEATHER_USAGE  "sm_weather <none|rain|snow|ash|fog|storm|auto>"

#include "snowwatch.sp"
#include "snowfall_entity.sp"
#include "snowfall.sp"
#include "snowstand.sp"

static bool s_bWeatherOverride;                   // sm_weather or a Weather Machine set this map's weather
static WeatherType s_eWeatherOverride = Weather_None;
static bool s_bWeatherAdmin;                      // ... and it was sm_weather: a Weather Machine cannot change it
static bool s_bMapWeather;                        // the map has precipitation of its own

void Weather_Init()
{
	static const char aliases[][] = { "sm_snow", "sm_hidesnow", "sm_togglesnow", "sm_fog", "sm_hidefog", "sm_togglefog" };
	for (int i = 0; i < sizeof(aliases); i++)
	{
		RegConsoleCmd(aliases[i], Command_SnowFog, "Toggle snow and fog");
	}
	SnowWatch_Init();
	Snowfall_Init();
	Snow_Init();
	Fall_Init();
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
	// sm_weather and a Weather Machine last until the map ends.
	s_bWeatherOverride = false;
	s_eWeatherOverride = Weather_None;
	s_bWeatherAdmin = false;
	s_bMapWeather = false;
	Fog_OnMapStart();
	Snow_OnMapStart();
	Fall_OnMapStart();
	Snowfall_OnMapStart();
}

/** Plugin unload: the snow and our fog go, players get the map's fog back. */
void Weather_OnPluginEnd()
{
	Fall_Set(Fall_None);
	Snow_SetFalling(false);
	Snowfall_Set(false);
	Fog_Set(Weather_None);
}

public void OnWeatherHolidayChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	Weather_Refresh();
}

public void Event_WeatherRoundStart(Event event, const char[] name, bool dontBroadcast)
{
	Theme_OnRoundStart();
	Weather_Refresh();
}

/** What should fall around the players: rain by hand, else what the theme of the map has. */
static FallKind Weather_FallWanted()
{
	FallKind kind = Fall_None;
	if (s_bWeatherOverride)
	{
		kind = s_eWeatherOverride == Weather_Rain ? Fall_Rain : Fall_None;
	}
	else
	{
		kind = Fall_OfTheme(Theme_Current());
	}
	return Fall_Can(kind) ? kind : Fall_None;
}

/** The weather this map should have. Leaves, fireflies, mist and dust are none, and no snow falls between them. */
static WeatherType Weather_Wanted()
{
	if (s_bWeatherOverride)
	{
		return s_eWeatherOverride;
	}
	FallKind fall = Weather_FallWanted();
	if (fall != Fall_None)
	{
		return fall == Fall_Rain ? Weather_Rain : Weather_None;
	}
	return Theme_Has(Theme_Current(), THEME_SNOWS) || Holiday_Active(Holiday_Christmas) ? Weather_Snow : Weather_None;
}

/** The look whose fog this map should have: a theme's comes before the Christmas one (or none, for a theme without fog); rain, and snow at another time of year, have none. */
static WeatherType Weather_FogWanted()
{
	bool rain = s_bWeatherOverride && s_eWeatherOverride == Weather_Rain;
	if (!s_bWeatherOverride || s_bMapWeather || rain || s_eWeatherOverride == Weather_Snow)
	{
		if (Theme_Current() != Theme_None)
		{
			return Theme_HasFog(Theme_Current()) ? Weather_Theme : Weather_None;
		}
		return !rain && Holiday_Active(Holiday_Christmas) ? Weather_Snow : Weather_None;
	}
	return s_eWeatherOverride;
}

/** The map has a func_precipitation of its own (ours carry a name, and lose it while they are being removed). */
static bool Weather_MapHasOwn()
{
	int entity = -1;
	char name[32];
	while ((entity = FindEntityByClassname(entity, "func_precipitation")) != -1)
	{
		GetEntPropString(entity, Prop_Data, "m_iName", name, sizeof(name));
		if (!StrEqual(name, SNOWFALL_NAME) && !(GetEntProp(entity, Prop_Data, "m_iEFlags") & SNOWFALL_KILLME))
		{
			return true;
		}
	}
	return false;
}

/** Puts up or takes down the fog, the snow, the rain and the leaves to match the wanted weather (cheap when nothing changed). */
void Weather_Refresh()
{
	s_bMapWeather = Weather_MapHasOwn();
	bool snow = Weather_Wanted() == Weather_Snow && !s_bMapWeather;
	Fog_Set(Weather_FogWanted());
	Snowfall_Set(snow && Snowfall_Allowed());
	Snow_SetFalling(snow && Snowfall_Allowed() && Snow_Allowed());
	Fall_Set(s_bMapWeather ? Fall_None : Weather_FallWanted());
}

void Weather_OnClientDisconnect(int client)
{
	Snow_OnClientDisconnect(client);
	Fall_OnClientDisconnect(client);
	Fog_OnClientDisconnect(client);
	Snowfall_UpdateTransmit(client);
}

/** Our snow, rain or leaves fall on this map (snowwatch.sp counts the players who drop meanwhile). */
bool Weather_Snowing()
{
	return Snow_Falling() || Snowfall_On() || Fall_Now() != Fall_None;
}

/** The player's `snow` setting changed (command, settings menu or website): show or hide it now. */
void Weather_ApplySetting(int client)
{
	Snowfall_UpdateTransmit(0);
	Snow_Update(client);
	Fall_Update(client);
	if (Seasonal_IsHuman(client))
	{
		Fog_Apply(client);
	}
}

/** The weather on this map right now: rain, snow, or the look of the fog. */
static WeatherType Weather_Current()
{
	if (Fall_Now() == Fall_Rain)
	{
		return Weather_Rain;
	}
	if (Snow_Falling() || Snowfall_On())
	{
		return Weather_Snow;
	}
	WeatherType look = Fog_Look();
	return look == Weather_Snow || look == Weather_Theme ? Weather_None : look; // the fog of Christmas or of a theme is no weather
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
	return look != Weather_None && look != Weather_Current() && !s_bWeatherAdmin && !Weather_MapHasOwn()
		&& (look != Weather_Snow || Snowfall_Possible() || (Snowfall_Allowed() && Snow_Allowed()));
}

/** Nobody set the weather of this map, so a Weather Machine's theme shows its fog; `snows`: and its snow can fall. */
bool Weather_ThemeFree(bool snows)
{
	return !s_bWeatherOverride
		&& (!snows || (!Weather_MapHasOwn() && (Snowfall_Possible() || (Snowfall_Allowed() && Snow_Allowed()))));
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
	Theme_SkyOwn(GetClientOfUserId(event.GetInt("userid")));
	Snow_OnSpawn(GetClientOfUserId(event.GetInt("userid")));
	Fall_OnSpawn(GetClientOfUserId(event.GetInt("userid")));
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
	if (g_bLowPerformance[client])
	{
		Seasonal_Reply(client, TITAN_LOWPERF_TEXT);
		return Plugin_Handled;
	}
	g_bSnowSetting[client] = !g_bSnowSetting[client];
	if (g_bApi)
	{
		TitanAPI_SetSetting(client, "snow", g_bSnowSetting[client] ? 1 : 0);
	}
	if (!g_bSnowSetting[client])
	{
		Seasonal_Reply(client, "Snow, rain, leaves and fog are now hidden. Type !snow to show them again.");
	}
	else if (Weather_Snowing() || Fog_Look() != Weather_None)
	{
		Seasonal_Reply(client, "Snow, rain, leaves and fog are now visible.");
	}
	else
	{
		Seasonal_Reply(client, "Snow, rain, leaves and fog are on. This map has none of them right now.");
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
		for (int i = 0; i < view_as<int>(Weather_Theme) && found == -1; i++)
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
	if (Weather_Current() != Weather_Wanted())
	{
		Seasonal_Reply(client, "That weather could not start. Rain needs titan_weather_fall 1; snow needs titan_weather_snowfall 1 (2 on MvM maps) and open ground. Both turn off when players drop together.");
		return Plugin_Handled;
	}
	Seasonal_Reply(client, "Weather is now %s.%s", g_sWeatherNames[Weather_Current()],
		Weather_Current() == Weather_Storm ? " Thin fog, and a soft glow of lightning every 25 to 55 seconds." : "");
	return Plugin_Handled;
}

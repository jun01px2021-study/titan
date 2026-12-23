// titan-seasonal: the themes of a map (titantf/titan#330, #1768): another sky,
// light and fog on a map that was made for something else. Our own rewrite of
// the idea of "[TF2] Themes" by J-Factor (GPL v3,
// https://forums.alliedmods.net/showthread.php?t=105608); the table is in
// themes_pure.sp. The first theme is the night of New Year's Eve.
//
// What a theme changes, all of it with things TF2 has itself (no downloads, no
// client commands, no screen overlays, no particles):
//   - the sky picture (sv_skyname). A player's game reads it when it loads the
//     map, so a map that is running keeps its picture for those who are on it;
//   - the light of the map (light style 0). Players, robots and anything else
//     that moves keep their own light, so they are as easy to see as before.
//     On a running map it changes in small steps, never at once;
//   - the fog: one of our own through weather_fog.sp, at most THEME_FOG_MAX, and
//     the colour of the fog in the far scenery. Only for players with `snow` on
//     (!snow, the settings menu, the website): the others keep the map's;
//   - a dark theme puts the glow of the sun out.
// The map gives all of it back when the theme ends; the next map starts fresh.
//
// The night comes by itself (titan_newyear_night): on every map that loads from
// 31 December 09:00 UTC until the last show of the New Year is over, and on a map
// that is running already 10 minutes before its next show. A map that is night
// already is left alone. A map with a weak sun gets the sky and the fog and keeps
// its light.
//
// `sm_theme night` shows a theme now, `sm_theme off` takes it away until the map
// ends, `sm_theme auto` goes back to the calendar; with `next` behind it, it is
// for the next map, with the sky picture for everyone. `sm_theme info` tells
// what is on. The weather goes first (weather.sp): a storm at night has the
// storm's fog.

#define THEME_CHECK       10.0  // seconds from one look at the clock to the next
#define THEME_STEP        5.0   // seconds from one step of the light to the next
#define THEME_SETTLED     30.0  // a map that has run this long is running, not starting
#define THEME_SUNS        8
#define THEME_USAGE       "sm_theme <info|night|off|auto> [next]"

static ConVar s_cvNight;
static ConVar s_cvSky;
static ThemeId s_eTheme = Theme_None;    // the theme on this map
static bool s_bByHand;                   // an admin chose for this map: the calendar leaves it alone
static bool s_bNextByHand;               // ... and for the next one
static ThemeId s_eNext = Theme_None;
static char s_sMapSky[64];               // the map's own sky
static int s_iSun = -1;                  // the brightness of its sun, -1 for none
static bool s_bMapNight;                 // it is night already
static int s_iLight = THEME_LIGHT_MAP;   // the light now, and where it is going
static int s_iLightGoal = THEME_LIGHT_MAP;
static Handle s_hLight;
static int s_iSuns[THEME_SUNS];          // the suns put out (refs)
static int s_iSunCount;
static int s_iSkyFogWas[MAXPLAYERS + 1][2]; // the player's own colours of the far fog
static bool s_bSkyFogSet[MAXPLAYERS + 1];

void Theme_Init()
{
	s_cvSky = FindConVar("sv_skyname");
	s_cvNight = CreateConVar("titan_newyear_night", "1", "Night sky, darker light and night fog on New Year's Eve, from an hour before the first midnight in the world until the last show is over (1 = on)", _, true, 0.0, true, 1.0);
	s_cvNight.AddChangeHook(ConVar_ThemeNight);
	RegAdminCmd("sm_theme", Command_Theme, ADMFLAG_CONFIG, "The sky, light and fog of this map, or of the next one: sm_theme <info|night|off|auto> [next]");
	CreateTimer(THEME_CHECK, Timer_Theme, _, TIMER_REPEAT);
}

/** After Weather_OnMapStart. The fog goes up with the weather, in OnConfigsExecuted. */
void Theme_OnMapStart()
{
	s_eTheme = Theme_None;
	s_iLight = THEME_LIGHT_MAP;
	s_iLightGoal = THEME_LIGHT_MAP;
	s_hLight = null; // the map change stopped it
	s_iSunCount = 0;
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_bSkyFogSet[client] = false;
	}
	s_bByHand = s_bNextByHand;
	ThemeId next = s_eNext;
	s_bNextByHand = false;
	s_eNext = Theme_None;
	Theme_ReadMap();

	int now = GetTime();
	int from, until;
	char first[32], last[32];
	Theme_NightWindow(now, from, until);
	NY_FormatUtc(from, first, sizeof(first));
	NY_FormatUtc(until, last, sizeof(last));
	LogMessage("Theme: this map has the sky %s and a sun of %d%s; New Year's night is %s, from %s to %s",
		s_sMapSky, s_iSun, s_bMapNight ? " (night already)" : "", s_cvNight.BoolValue ? "on" : "off", first, last);

	if (s_bByHand)
	{
		Theme_Start(next, true, "asked for on the last map");
		return;
	}
	if (!s_cvNight.BoolValue || !Theme_NightHours(now))
	{
		return;
	}
	// Loaded while the map runs: only a map that had the night before the plugin was replaced goes on with it.
	char sky[64];
	s_cvSky.GetString(sky, sizeof(sky));
	if (GetGameTime() < THEME_SETTLED || StrEqual(sky, g_sThemeSky[Theme_Night], false))
	{
		Theme_Start(Theme_Night, true, "New Year's Eve");
	}
}

/** Unload: the map gets its light, its sun and its far fog back. Its sky stays, so a new version knows there was a theme. */
void Theme_OnPluginEnd()
{
	if (s_iLight != THEME_LIGHT_MAP)
	{
		Theme_SetLight(THEME_LIGHT_MAP);
	}
	s_eTheme = Theme_None;
	Theme_SunBack();
	Theme_SkyFogAll();
}

void Theme_OnClientDisconnect(int client)
{
	s_bSkyFogSet[client] = false;
}

/** The theme on this map, Theme_None for the map's own look. */
ThemeId Theme_Current()
{
	return s_eTheme;
}

public void ConVar_ThemeNight(ConVar convar, const char[] oldValue, const char[] newValue)
{
	if (!convar.BoolValue && !s_bByHand && s_eTheme == Theme_Night)
	{
		Theme_Stop("titan_newyear_night is 0");
	}
}

/** The clock: a map that was running before New Year's Eve began turns to night shortly before its show. */
public Action Timer_Theme(Handle timer)
{
	if (s_eTheme == Theme_None && !s_bByHand && !s_bMapNight && s_cvNight.BoolValue && Theme_NightFadeDue(GetTime()))
	{
		Theme_Start(Theme_Night, false, "New Year's Eve, a show in 10 minutes");
	}
	return Plugin_Continue;
}

/** The map's own sky and sun, from the entities it was made with. */
static void Theme_ReadMap()
{
	s_sMapSky[0] = '\0';
	s_iSun = -1;
	char classname[32], light[64];
	int count = EntityLump.Length();
	for (int i = 0; i < count && (s_sMapSky[0] == '\0' || s_iSun == -1); i++)
	{
		EntityLumpEntry entry = EntityLump.Get(i);
		classname[0] = '\0';
		light[0] = '\0';
		entry.GetNextKey("classname", classname, sizeof(classname));
		if (StrEqual(classname, "worldspawn"))
		{
			entry.GetNextKey("skyname", s_sMapSky, sizeof(s_sMapSky));
		}
		else if (StrEqual(classname, "light_environment") && s_iSun == -1)
		{
			entry.GetNextKey("_light", light, sizeof(light));
			s_iSun = Theme_SunBrightness(light);
		}
		delete entry;
	}
	if (s_sMapSky[0] == '\0')
	{
		s_cvSky.GetString(s_sMapSky, sizeof(s_sMapSky));
	}
	s_bMapNight = Theme_IsNightSky(s_sMapSky);
}

/** Puts a theme on. `atOnce`: the map is starting, so there is nobody to see the light change. False when the map keeps its look. */
static bool Theme_Start(ThemeId theme, bool atOnce, const char[] why)
{
	if (theme == Theme_None)
	{
		return false;
	}
	if (g_bThemeDark[theme] && s_bMapNight)
	{
		LogMessage("Theme: %s wanted (%s), but this map is night already and stays as it is", g_sThemeNames[theme], why);
		return false;
	}
	s_eTheme = theme;
	s_cvSky.SetString(g_sThemeSky[theme]);
	int light = Theme_LightFor(theme, s_iSun);
	Theme_LightTo(light, atOnce);
	if (g_bThemeDark[theme])
	{
		Theme_SunOut();
	}
	Theme_SkyFogAll();
	if (!atOnce)
	{
		Weather_Refresh(); // the fog
	}
	LogMessage("Theme: %s on (%s): sky %s, light %c, %d suns out%s", g_sThemeNames[theme], why, g_sThemeSky[theme], light, s_iSunCount,
		atOnce ? "" : "; players who are here see the new sky picture on the next map");
	return true;
}

/** Gives the map its own look back, the light in steps. */
static void Theme_Stop(const char[] why)
{
	if (s_eTheme == Theme_None)
	{
		return;
	}
	LogMessage("Theme: %s off (%s), the map has its own look again", g_sThemeNames[s_eTheme], why);
	s_eTheme = Theme_None;
	s_cvSky.SetString(s_sMapSky);
	Theme_LightTo(THEME_LIGHT_MAP, false);
	Theme_SunBack();
	Theme_SkyFogAll();
	Weather_Refresh();
}

static void Theme_LightTo(int goal, bool atOnce)
{
	s_iLightGoal = goal;
	if (atOnce)
	{
		if (s_iLight != goal)
		{
			Theme_SetLight(goal);
		}
		return;
	}
	if (s_iLight != goal && s_hLight == null)
	{
		s_hLight = CreateTimer(THEME_STEP, Timer_ThemeLight, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Timer_ThemeLight(Handle timer)
{
	if (s_iLight != s_iLightGoal)
	{
		Theme_SetLight(Theme_LightStep(s_iLight, s_iLightGoal));
	}
	if (s_iLight != s_iLightGoal)
	{
		return Plugin_Continue;
	}
	s_hLight = null;
	return Plugin_Stop;
}

static void Theme_SetLight(int light)
{
	char style[2];
	style[0] = light;
	SetLightStyle(0, style);
	s_iLight = light;
}

/** Puts out the suns that shine, and remembers them. */
static void Theme_SunOut()
{
	int sun = -1;
	while (s_iSunCount < THEME_SUNS && (sun = FindEntityByClassname(sun, "env_sun")) != -1)
	{
		if (GetEntProp(sun, Prop_Data, "m_bOn"))
		{
			AcceptEntityInput(sun, "TurnOff");
			s_iSuns[s_iSunCount++] = EntIndexToEntRef(sun);
		}
	}
}

static void Theme_SunBack()
{
	for (int i = 0; i < s_iSunCount; i++)
	{
		if (EntRefToEntIndex(s_iSuns[i]) != INVALID_ENT_REFERENCE)
		{
			AcceptEntityInput(s_iSuns[i], "TurnOn");
		}
	}
	s_iSunCount = 0;
}

static void Theme_SkyFogAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Seasonal_IsHuman(client))
		{
			Theme_SkyFog(client);
		}
	}
}

/**
 * The colour of the fog in the far scenery (the 3D skybox) for this player: the
 * theme's with `snow` on, else the map's. Whether there is any, and how far off,
 * stays the map's. The game copies the map's colours to a player once, when they
 * join, so this is done again at every spawn (Fog_Apply).
 */
void Theme_SkyFog(int client)
{
	static const char props[][] = { "m_skybox3d.fog.colorPrimary", "m_skybox3d.fog.colorSecondary" };
	if (s_eTheme != Theme_None && g_bSnowSetting[client])
	{
		int color = g_iThemeSkyFogColor[s_eTheme][0] | (g_iThemeSkyFogColor[s_eTheme][1] << 8)
			| (g_iThemeSkyFogColor[s_eTheme][2] << 16) | (255 << 24);
		if (GetEntProp(client, Prop_Send, props[0]) == color)
		{
			return;
		}
		for (int i = 0; i < sizeof(props); i++)
		{
			s_iSkyFogWas[client][i] = GetEntProp(client, Prop_Send, props[i]);
			SetEntProp(client, Prop_Send, props[i], color);
		}
		s_bSkyFogSet[client] = true;
	}
	else if (s_bSkyFogSet[client])
	{
		for (int i = 0; i < sizeof(props); i++)
		{
			SetEntProp(client, Prop_Send, props[i], s_iSkyFogWas[client][i]);
		}
		s_bSkyFogSet[client] = false;
	}
}

/** sm_theme <info|night|off|auto> [next] */
public Action Command_Theme(int client, int args)
{
	char arg[16], when[16];
	GetCmdArg(1, arg, sizeof(arg));
	GetCmdArg(2, when, sizeof(when));
	bool next = StrEqual(when, "next", false);
	bool off = StrEqual(arg, "off", false);
	bool calendar = StrEqual(arg, "auto", false);
	ThemeId theme = Theme_ByName(arg);
	if (args < 1 || StrEqual(arg, "info", false))
	{
		Seasonal_Reply(client, "Theme: %s%s. The map's own sky is %s, its sun %d%s. Next map: %s. Usage: %s", g_sThemeNames[s_eTheme],
			s_bByHand ? " (by hand)" : "", s_sMapSky, s_iSun, s_bMapNight ? ", so it is night already" : "",
			s_bNextByHand ? g_sThemeNames[s_eNext] : "by the calendar", THEME_USAGE);
		return Plugin_Handled;
	}
	if ((theme == Theme_None && !off && !calendar) || (when[0] != '\0' && !next))
	{
		Seasonal_Reply(client, "Usage: %s", THEME_USAGE);
		return Plugin_Handled;
	}
	LogAction(client, -1, "\"%L\" set the theme to %s%s", client, arg, next ? " for the next map" : "");
	if (next)
	{
		s_bNextByHand = !calendar;
		s_eNext = theme;
		Seasonal_Reply(client, "The next map gets %s.", calendar ? "its theme by the calendar" : off ? "no theme" : g_sThemeNames[theme]);
		return Plugin_Handled;
	}
	s_bByHand = !calendar;
	if (off || calendar)
	{
		bool night = calendar && s_cvNight.BoolValue && Theme_NightHours(GetTime());
		if (!night)
		{
			Theme_Stop("sm_theme");
		}
		else if (s_eTheme == Theme_None)
		{
			Theme_Start(Theme_Night, false, "New Year's Eve");
		}
		Seasonal_Reply(client, "Theme is now %s.", g_sThemeNames[s_eTheme]);
		return Plugin_Handled;
	}
	if (theme != s_eTheme)
	{
		Theme_Stop("another theme");
		if (!Theme_Start(theme, false, "sm_theme"))
		{
			Seasonal_Reply(client, "This map is night already, so it stays as it is.");
			return Plugin_Handled;
		}
	}
	Seasonal_Reply(client, "Theme is now %s: the light changes over half a minute. The sky picture only changes when a map loads: sm_theme %s next.", arg, arg);
	return Plugin_Handled;
}

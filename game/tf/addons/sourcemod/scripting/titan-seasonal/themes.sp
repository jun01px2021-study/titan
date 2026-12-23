// titan-seasonal: the themes of a map (titantf/titan#330, #1768): another sky,
// light and fog on a map that was made for something else. Our own rewrite of
// the idea of "[TF2] Themes" by J-Factor (GPL v3,
// https://forums.alliedmods.net/showthread.php?t=105608); the table is in
// themes_pure.sp, who gets to choose in themes_choose.sp, the menu in
// themes_menu.sp.
//
// What a theme changes, all of it with things TF2 has itself (no downloads, no
// client commands, no screen overlays, no particles), and all of it on the map
// that is running, without a new round:
//   - the sky picture (sv_skyname). The server sends the new name to everyone, and
//     TF2 compares it with the picture it has every time it draws the sky
//     (R_DrawSkyBox), then loads the new one. Valve's skybox_swapper does the same;
//   - the light of the map (light style 0). Players, robots and anything else
//     that moves keep their own light, so they are as easy to see as before.
//     On a running map it changes in small steps over a few seconds;
//   - the fog: one of our own through weather_fog.sp, at most THEME_FOG_MAX, and
//     the colour of the fog in the far scenery. Only for players with `snow` on
//     (!snow, the settings menu, the website): the others keep the map's;
//   - the glow of the sun goes out.
// The map gives all of it back when the theme ends; the next map starts fresh.
// The weather goes first (weather.sp): a storm at night has the storm's fog.

#define THEME_STEP        1.0   // seconds from one step of the light to the next
#define THEME_SUNS        8

static ConVar s_cvSky;
static ThemeId s_eTheme = Theme_None;    // the theme on this map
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
	ThemeChoose_Init();
	ThemeMenu_Init();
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
	Theme_ReadMap();
	char sky[64];
	s_cvSky.GetString(sky, sizeof(sky));
	ThemeMenu_OnMapStart();
	ThemeChoose_OnMapStart(sky);
	if (s_eTheme == Theme_None && !StrEqual(sky, s_sMapSky, false) && Theme_IsOurSky(sky))
	{
		s_cvSky.SetString(s_sMapSky); // left behind by the plugin before this one, and nobody wants it now
	}
}

/** Unload: the map gets its light, its sun and its far fog back. Its sky stays, so a new version knows there was a theme. */
void Theme_OnPluginEnd()
{
	ThemeMenu_PreviewEnd();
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

/** It is night on this map already. */
bool Theme_MapIsNight()
{
	return s_bMapNight;
}

/** The map's own sky, and the brightness of its sun (-1 for none). */
int Theme_MapLook(char[] sky, int maxlen)
{
	strcopy(sky, maxlen, s_sMapSky);
	return s_iSun;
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

/**
 * Gives the map a theme, or its own look back (Theme_None). `atOnce`: the map is
 * starting, so there is nobody to see the light change. A map that is night
 * already keeps its look when the theme is night.
 */
void Theme_Set(ThemeId theme, bool atOnce, const char[] why)
{
	if (theme == Theme_Night && s_bMapNight)
	{
		LogMessage("Theme: night wanted (%s), but this map is night already and stays as it is", why);
		theme = Theme_None;
	}
	if (theme == s_eTheme)
	{
		return;
	}
	s_eTheme = theme;
	char sky[64];
	Theme_SkyName(theme, sky, sizeof(sky));
	s_cvSky.SetString(sky);
	Theme_LightTo(theme == Theme_None ? THEME_LIGHT_MAP : Theme_LightFor(theme, s_iSun), atOnce);
	if (theme == Theme_None)
	{
		Theme_SunBack();
	}
	else
	{
		Theme_SunOut();
	}
	Theme_SkyFogAll();
	if (!atOnce)
	{
		Weather_Refresh(); // the fog
	}
	LogMessage("Theme: %s on (%s): sky %s, light %c, %d suns out", g_sThemeNames[theme], why, sky, s_iLightGoal, s_iSunCount);
}

/** The sky picture of a theme, the map's own for Theme_None. */
static void Theme_SkyName(ThemeId theme, char[] sky, int maxlen)
{
	strcopy(sky, maxlen, theme == Theme_None ? s_sMapSky : g_sThemeSky[theme]);
}

/** Shows one player the sky of a theme; the others keep theirs (the preview of themes_menu.sp). */
void Theme_SkyTo(int client, ThemeId theme)
{
	char sky[64];
	Theme_SkyName(theme, sky, sizeof(sky));
	s_cvSky.ReplicateToClient(client, sky);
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
	ThemeId theme = Fog_ThemeSeen(client);
	if (theme != Theme_None && g_bSnowSetting[client])
	{
		int color = g_iThemeSkyFogColor[theme][0] | (g_iThemeSkyFogColor[theme][1] << 8)
			| (g_iThemeSkyFogColor[theme][2] << 16) | (255 << 24);
		if (GetEntProp(client, Prop_Send, props[0]) == color)
		{
			return;
		}
		for (int i = 0; i < sizeof(props); i++)
		{
			if (!s_bSkyFogSet[client])
			{
				s_iSkyFogWas[client][i] = GetEntProp(client, Prop_Send, props[i]); // the map's, not the last theme's
			}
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

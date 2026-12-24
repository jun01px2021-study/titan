// titan-seasonal: the pure part of the map themes (themes.sp, titantf/titan#330,
// #1768): the table of themes, which one a map gets, which maps are night already
// and when New Year's Eve is night. The idea and most skies, lights and fog colours
// are those of "[TF2] Themes" by J-Factor (GPL v3,
// https://forums.alliedmods.net/showthread.php?t=105608). Included by
// titan-seasonal.sp and by tests/test-titan-seasonal.sp (`bun run
// game:test:sm`). Needs <sourcemod> and newyear_pure.sp first.
//
// A new theme is one more line in each table here, no other code. The sky must be
// one that TF2 ships (materials/skybox), so nobody downloads anything.
//
// Not taken over from the original: Rainy and Sun Shower (no rain, #900), Fireflies
// (its particles are a download), Graphic Novel, Frag Video, Underwater and
// Nostalgia (colour files to download, or a picture over the whole screen) and
// Spring (only another sky).

#define THEME_LIGHT_MAP   'm'  // the light the map was made with ("a" is black, "z" twice as bright)
#define THEME_SUN_DIM     130  // a map whose own sun is weaker than this is dark enough already
#define THEME_FOG_MAX     0.30 // at most this much fog at any distance, so nobody can hide in it
#define THEME_ITEM_FOG    2500.0 // a Weather Machine offers no theme whose fog is thickest nearer than this ...
#define THEME_ITEM_LIGHT  'i'  // ... and none darker than this, so players and robots stay easy to see
#define THEME_NIGHT_FADE  600  // a map that is running turns to night this long before its first show, in seconds

enum ThemeId
{
	Theme_None = 0,
	Theme_Night,
	Theme_Storm,
	Theme_Foggy,
	Theme_Sunset,
	Theme_Blizzard,
	Theme_StormyNight,
	Theme_SnowyNight,
	Theme_MistyNight,
	Theme_Spooky,
	Theme_Twilight,
	Theme_Summer,
	Theme_Autumn,
	Theme_Frosty,
	Theme_Windy,
	Theme_Count
}

#define THEME_CHOICES     (view_as<int>(Theme_Count) + 1) // what an admin can pick: "none", every theme and "random"
#define THEME_RANDOM      view_as<int>(Theme_Count)       // another theme on every map
#define THEME_UNSET       -1                              // nobody chose
#define THEME_LIGHTNING   (1 << 0) // the soft lightning of the storm (weather_fog.sp)
#define THEME_SNOWS       (1 << 1) // our snow falls, where the map and the settings let it (weather.sp)

stock const char g_sThemeNames[][] = // for commands and the saved file
{
	"none",
	"night",
	"storm",
	"foggy",
	"sunset",
	"blizzard",
	"stormynight",
	"snowynight",
	"mistynight",
	"spooky",
	"twilight",
	"summer",
	"autumn",
	"frosty",
	"windy"
};
stock const char g_sThemeTitles[][] =
{
	"The map's own look", // none
	"Night", // night
	"Storm", // storm
	"Foggy morning", // foggy
	"Sunset", // sunset
	"Blizzard", // blizzard
	"Stormy night", // stormynight
	"Snowy night", // snowynight
	"Misty night", // mistynight
	"Spooky", // spooky
	"Twilight", // twilight
	"Summer", // summer
	"Autumn", // autumn
	"Frosty day", // frosty
	"Windy and dusty"  // windy
};
stock const char g_sThemeSky[][] =
{
	"", // none
	"sky_night_01", // night
	"sky_alpinestorm_01", // storm
	"sky_morningsnow_01", // foggy
	"sky_well_01", // sunset
	"sky_stormfront_01", // blizzard
	"sky_night_01", // stormynight
	"sky_night_01", // snowynight
	"sky_night_01", // mistynight
	"sky_halloween_night_01", // spooky
	"sky_nightfall_01", // twilight
	"sky_tf2_04", // summer
	"sky_harvest_01", // autumn
	"sky_day02_05", // frosty
	"sky_trainyard_01"  // windy
};
stock const int g_iThemeLight[] = // a map with a weak sun keeps its own
{
	THEME_LIGHT_MAP, // none
	'i', // night
	'j', // storm
	'l', // foggy
	'k', // sunset
	'k', // blizzard
	'h', // stormynight
	'i', // snowynight
	'i', // mistynight
	'i', // spooky
	'j', // twilight
	'o', // summer
	'l', // autumn
	'n', // frosty
	'l'  // windy
};
stock const int g_iThemeFogColor[][3] =
{
	{ 0, 0, 0 }, // none
	{ 16, 20, 34 }, // night
	{ 52, 58, 66 }, // storm
	{ 196, 204, 210 }, // foggy
	{ 150, 78, 72 }, // sunset
	{ 206, 216, 226 }, // blizzard
	{ 20, 24, 32 }, // stormynight
	{ 58, 68, 92 }, // snowynight
	{ 88, 100, 112 }, // mistynight
	{ 64, 34, 88 }, // spooky
	{ 112, 68, 122 }, // twilight
	{ 240, 214, 160 }, // summer
	{ 190, 126, 66 }, // autumn
	{ 168, 196, 230 }, // frosty
	{ 180, 150, 106 }  // windy
};
stock const float g_flThemeFogStart[] =
{
	0.0, // none
	400.0, // night
	200.0, // storm
	0.0, // foggy
	300.0, // sunset
	-100.0, // blizzard
	100.0, // stormynight
	200.0, // snowynight
	0.0, // mistynight
	200.0, // spooky
	300.0, // twilight
	600.0, // summer
	400.0, // autumn
	200.0, // frosty
	200.0  // windy
};
stock const float g_flThemeFogEnd[] =
{
	0.0, // none
	4000.0, // night
	3000.0, // storm
	1800.0, // foggy
	4000.0, // sunset
	1000.0, // blizzard
	2600.0, // stormynight
	3000.0, // snowynight
	1600.0, // mistynight
	2800.0, // spooky
	3500.0, // twilight
	6000.0, // summer
	4500.0, // autumn
	3500.0, // frosty
	3000.0  // windy
};
stock const float g_flThemeFogDensity[] =
{
	0.0, // none
	0.25, // night
	0.30, // storm
	0.30, // foggy
	0.25, // sunset
	0.30, // blizzard
	0.30, // stormynight
	0.25, // snowynight
	0.30, // mistynight
	0.30, // spooky
	0.28, // twilight
	0.15, // summer
	0.22, // autumn
	0.25, // frosty
	0.28  // windy
};
stock const int g_iThemeSkyFogColor[][3] = // the far hills behind the map
{
	{ 0, 0, 0 }, // none
	{ 24, 28, 38 }, // night
	{ 58, 64, 72 }, // storm
	{ 190, 198, 204 }, // foggy
	{ 90, 42, 40 }, // sunset
	{ 180, 190, 200 }, // blizzard
	{ 22, 26, 34 }, // stormynight
	{ 40, 48, 66 }, // snowynight
	{ 56, 64, 74 }, // mistynight
	{ 44, 24, 62 }, // spooky
	{ 70, 42, 80 }, // twilight
	{ 226, 206, 164 }, // summer
	{ 150, 104, 64 }, // autumn
	{ 170, 194, 222 }, // frosty
	{ 166, 140, 104 }  // windy
};
stock const int g_iThemeExtra[] =
{
	0, // none
	0, // night
	THEME_LIGHTNING, // storm
	0, // foggy
	0, // sunset
	THEME_SNOWS, // blizzard
	THEME_LIGHTNING, // stormynight
	THEME_SNOWS, // snowynight
	0, // mistynight
	0, // spooky
	0, // twilight
	0, // summer
	0, // autumn
	0, // frosty
	0  // windy
};

/** Parts of the names of night skies, of TF2's own and of the maps we run. */
static const char s_sNightSkies[][] =
{
	"night", "halloween", "black", "hell", "murky", "mannsylvania", "farmageddon",
	"stranded", "invasion2fort", "aquarius", "minecraftdusk"
};

/** The theme of that name, Theme_None when there is none ("none" itself is no theme). */
ThemeId Theme_ByName(const char[] name)
{
	for (int i = 1; i < view_as<int>(Theme_Count); i++)
	{
		if (StrEqual(name, g_sThemeNames[i], false))
		{
			return view_as<ThemeId>(i);
		}
	}
	return Theme_None;
}

/** The sky picture of one of the themes. */
bool Theme_IsOurSky(const char[] sky)
{
	for (int i = 1; i < view_as<int>(Theme_Count); i++)
	{
		if (StrEqual(sky, g_sThemeSky[i], false))
		{
			return true;
		}
	}
	return false;
}

/** The choice of that name: a theme, "none" or "off" for the map's own look, "random"; THEME_UNSET for anything else. */
int Theme_ChoiceByName(const char[] name)
{
	if (StrEqual(name, "random", false))
	{
		return THEME_RANDOM;
	}
	if (StrEqual(name, "none", false) || StrEqual(name, "off", false))
	{
		return view_as<int>(Theme_None);
	}
	ThemeId theme = Theme_ByName(name);
	return theme == Theme_None ? THEME_UNSET : view_as<int>(theme);
}

/** The name of a choice for commands and the saved file. */
void Theme_ChoiceName(int choice, char[] name, int maxlen)
{
	strcopy(name, maxlen, choice == THEME_RANDOM ? "random" : choice == THEME_UNSET ? "" : g_sThemeNames[choice]);
}

/** ... and for people. */
void Theme_ChoiceTitle(int choice, char[] title, int maxlen)
{
	strcopy(title, maxlen, choice == THEME_RANDOM ? "Random" : choice == THEME_UNSET ? "nothing" : g_sThemeTitles[choice]);
}

enum ThemeFrom
{
	ThemeFrom_Nobody = 0,
	ThemeFrom_Admin,  // for this map, by hand
	ThemeFrom_Date,   // the night of New Year's Eve
	ThemeFrom_Map,    // saved for this map
	ThemeFrom_Every,  // saved for every map of this server
	ThemeFrom_Item    // a Weather Machine, until the map ends
}

/** Which choice a map gets, first to last: an admin's for this map, New Year's Eve, the one saved for the map, the one for every map, a Weather Machine's. */
int Theme_Choose(int hand, bool night, int saved, int every, int item, ThemeFrom &from)
{
	from = hand != THEME_UNSET ? ThemeFrom_Admin : night ? ThemeFrom_Date : saved != THEME_UNSET ? ThemeFrom_Map
		: every != THEME_UNSET ? ThemeFrom_Every : item != THEME_UNSET ? ThemeFrom_Item : ThemeFrom_Nobody;
	switch (from)
	{
		case ThemeFrom_Admin:
		{
			return hand;
		}
		case ThemeFrom_Date:
		{
			return view_as<int>(Theme_Night);
		}
		case ThemeFrom_Map:
		{
			return saved;
		}
		case ThemeFrom_Every:
		{
			return every;
		}
		case ThemeFrom_Item:
		{
			return item;
		}
	}
	return view_as<int>(Theme_None);
}

/** A Weather Machine may offer this theme: it never hides players or robots, and it is not Night on a map that is night already. */
bool Theme_ForItem(ThemeId theme, bool mapNight)
{
	return theme > Theme_None && theme < Theme_Count && g_flThemeFogEnd[theme] >= THEME_ITEM_FOG
		&& g_iThemeLight[theme] >= THEME_ITEM_LIGHT && !(mapNight && theme == Theme_Night);
}

/** A theme for "random": `roll` is any number from 0 up. Never `last`, and no night on a map that is night already. */
ThemeId Theme_Random(int roll, ThemeId last, bool mapNight)
{
	ThemeId left[Theme_Count];
	int count = 0;
	for (int i = 1; i < view_as<int>(Theme_Count); i++)
	{
		ThemeId theme = view_as<ThemeId>(i);
		if (theme != last && !(mapNight && theme == Theme_Night))
		{
			left[count++] = theme;
		}
	}
	return left[roll % count];
}

/** The map's sky is a night sky already. */
bool Theme_IsNightSky(const char[] sky)
{
	if (StrContains(sky, "goldnight_01", false) != -1)
	{
		return false; // a bright evening in spite of its name
	}
	for (int i = 0; i < sizeof(s_sNightSkies); i++)
	{
		if (StrContains(sky, s_sNightSkies[i], false) != -1)
		{
			return true;
		}
	}
	return false;
}

/** The brightness in a light's "_light" value ("255 240 200 500" is 500), -1 when there is none. */
int Theme_SunBrightness(const char[] light)
{
	char parts[5][16];
	return ExplodeString(light, " ", parts, sizeof(parts), sizeof(parts[])) >= 4 ? StringToInt(parts[3]) : -1;
}

/** The light letter of a theme on a map with this sun (-1: no sun at all). A map that is dim keeps its own light. */
int Theme_LightFor(ThemeId theme, int sun)
{
	return sun < THEME_SUN_DIM ? THEME_LIGHT_MAP : g_iThemeLight[theme];
}

/** The theme has this extra (THEME_LIGHTNING, THEME_SNOWS). */
bool Theme_Has(ThemeId theme, int extra)
{
	return (g_iThemeExtra[theme] & extra) != 0;
}

/** One step of the light from `now` to `goal`. */
int Theme_LightStep(int now, int goal)
{
	return now == goal ? now : now < goal ? now + 1 : now - 1;
}

/** When New Year's Eve is night: from an hour before the first midnight in the world until the last show is over. */
void Theme_NightWindow(int now, int &from, int &until)
{
	int utc = NY_DaysFromCivil(NY_YearNear(now), 1, 1) * 86400;
	from = utc - (NY_FIRST_ZONE + 1) * 3600;
	until = utc - NY_LAST_ZONE * 3600 + NY_LINGER_MAX;
}

/** A map that loads now gets the night. */
bool Theme_NightHours(int now)
{
	int from, until;
	Theme_NightWindow(now, from, until);
	return now >= from && now < until;
}

/** A map that is running turns to night now: its next show is close. */
bool Theme_NightFadeDue(int now)
{
	int at, hours, year;
	return Theme_NightHours(now) && NY_NextMidnight(now, at, hours, year, 0) && at - now <= THEME_NIGHT_FADE;
}

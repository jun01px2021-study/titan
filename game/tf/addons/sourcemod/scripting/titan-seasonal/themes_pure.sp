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

#define THEME_LIGHT_MAP   'm'  // the light the map was made with ("a" is black, "z" twice as bright)
#define THEME_SUN_DIM     130  // a map whose own sun is weaker than this is dark enough already
#define THEME_FOG_MAX     0.30 // at most this much fog at any distance, so nobody can hide in it
#define THEME_NIGHT_FADE  600  // a map that is running turns to night this long before its first show, in seconds

enum ThemeId
{
	Theme_None = 0,
	Theme_Night,
	Theme_Storm,
	Theme_Foggy,
	Theme_Sunset,
	Theme_Count
}

#define THEME_CHOICES     (view_as<int>(Theme_Count) + 1) // what an admin can pick: "none", every theme and "random"
#define THEME_RANDOM      view_as<int>(Theme_Count)       // another theme on every map
#define THEME_UNSET       -1                              // nobody chose

stock const char g_sThemeNames[][] = { "none", "night", "storm", "foggy", "sunset" };       // for commands and the saved file
stock const char g_sThemeTitles[][] = { "The map's own look", "Night", "Storm", "Foggy morning", "Sunset" };
stock const char g_sThemeSky[][] = { "", "sky_night_01", "sky_alpinestorm_01", "sky_morningsnow_01", "sky_well_01" };
stock const int g_iThemeLight[] = { THEME_LIGHT_MAP, 'i', 'j', 'l', 'k' };                  // a map with a weak sun keeps its own
stock const int g_iThemeFogColor[][3] = { { 0, 0, 0 }, { 16, 20, 34 }, { 52, 58, 66 }, { 196, 204, 210 }, { 150, 78, 72 } };
stock const float g_flThemeFogStart[] = { 0.0, 400.0, 200.0, 0.0, 300.0 };
stock const float g_flThemeFogEnd[] = { 0.0, 4000.0, 3000.0, 1800.0, 4000.0 };
stock const float g_flThemeFogDensity[] = { 0.0, 0.25, 0.30, 0.30, 0.25 };
stock const int g_iThemeSkyFogColor[][3] = { { 0, 0, 0 }, { 24, 28, 38 }, { 58, 64, 72 }, { 190, 198, 204 }, { 90, 42, 40 } }; // the far hills behind the map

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
	ThemeFrom_Every   // saved for every map of this server
}

/** Which choice a map gets, first to last: an admin's for this map, New Year's Eve, the one saved for the map, the one for every map. */
int Theme_Choose(int hand, bool night, int saved, int every, ThemeFrom &from)
{
	from = hand != THEME_UNSET ? ThemeFrom_Admin : night ? ThemeFrom_Date : saved != THEME_UNSET ? ThemeFrom_Map
		: every != THEME_UNSET ? ThemeFrom_Every : ThemeFrom_Nobody;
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
	}
	return view_as<int>(Theme_None);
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

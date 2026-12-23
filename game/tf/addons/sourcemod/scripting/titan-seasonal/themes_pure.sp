// titan-seasonal: the pure part of the map themes (themes.sp, titantf/titan#330,
// #1768): the table of themes, which maps are night already and when New Year's
// Eve is night. The idea and the night's sky, light and fog colour are those of
// "[TF2] Themes" by J-Factor (GPL v3,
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
	Theme_Count
}

stock const char g_sThemeNames[][] = { "none", "night" };
stock const char g_sThemeSky[][] = { "", "sky_night_01" };
stock const int g_iThemeLight[] = { THEME_LIGHT_MAP, 'i' };
stock const bool g_bThemeDark[] = { false, true };                   // night: the sun goes, and a map that is night already is left alone
stock const int g_iThemeFogColor[][3] = { { 0, 0, 0 }, { 16, 20, 34 } };
stock const float g_flThemeFogStart[] = { 0.0, 400.0 };
stock const float g_flThemeFogEnd[] = { 0.0, 4000.0 };
stock const float g_flThemeFogDensity[] = { 0.0, 0.25 };
stock const int g_iThemeSkyFogColor[][3] = { { 0, 0, 0 }, { 24, 28, 38 } }; // the far hills behind the map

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

/** The light letter of a theme on a map with this sun (-1: no sun at all). A dark theme leaves a dim map its own light. */
int Theme_LightFor(ThemeId theme, int sun)
{
	return g_bThemeDark[theme] && sun < THEME_SUN_DIM ? THEME_LIGHT_MAP : g_iThemeLight[theme];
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

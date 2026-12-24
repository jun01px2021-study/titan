// titan-seasonal: how a theme looks, one ThemeLook for each (titantf/titan#1857): the
// built-in ones come from themes_table.sp, an admin's mix and the saved presets are kept
// here. Pure, included by themes_pure.sp. Everything that shows a theme asks Look_Of, so
// a mix and a preset work wherever a built-in theme does.
//
// The number of a theme goes on after the built-in ones: "random" (no look), the mix on
// this map, the one an admin looks at alone, then the presets. Every change of a look
// gets a new `version`, which is how the map notices (Theme_Set, the names of the fogs).

#include "themes_skies.sp"

#define THEME_MIX          view_as<ThemeId>(view_as<int>(Theme_Count) + 1) // a mix that is not saved, on this map
#define THEME_DRAFT        view_as<ThemeId>(view_as<int>(Theme_Count) + 2) // the one an admin looks at alone
#define THEME_PRESET       (view_as<int>(Theme_Count) + 3)                 // the first saved preset
#define THEME_PRESETS      64    // the website keeps no more than this
#define THEME_OWN          67    // THEME_PRESET + THEME_PRESETS - Theme_Count
#define THEME_MIX_NAME     "custom"
#define THEME_SKY_MAP      "map" // the map's own sky
#define THEME_AIRS         7     // what can be in the air; the place is the bit of THEME_LIGHTNING and so on
#define THEME_AIR_SNOW     1
#define THEME_AIR_LEAVES   2     // from here on in the order of FallKind (weather_fall_pure.sp)
#define THEME_AIR_NORMAL   2     // 0 is off, 1 light, 2 normal, 3 heavy
#define THEME_AIR_MOST     3
#define THEME_LIGHT_LOW    'h'   // darker hides players
#define THEME_LIGHT_HIGH   'p'
#define THEME_FOG_NEAR     1000.0 // the thickest fog is never nearer than this
#define THEME_FOG_FAR      8000.0
#define THEME_FOG_FLASH    0.10  // the lightning is a glow in the fog, so with it there is at least this much

enum struct ThemeLook
{
	char name[16];     // "" = nothing here
	char title[32];
	char sky[32];
	int light;         // the letter
	int fogColor[3];
	int farColor[3];   // of the hills behind the map
	float fogStart;
	float fogEnd;
	float fogDensity;  // 0 = the map's own fog
	char colors[24];   // colour files with a space between
	int strength;      // of the colours, in percent
	int air[THEME_AIRS];
	int rev;           // the website's number for this state of a preset
	int version;
}

ThemeLook g_ThemeOwn[THEME_OWN];
int g_iThemeVersions;

stock const char g_sLookAirTitles[][] = { "Lightning", "Snow", "Leaves", "Rain", "Fireflies", "Mist", "Wind and dust" };
stock const char g_sLookAirKeys[][] = { "lightning", "snow", "leaves", "rain", "fireflies", "mist", "wind" }; // the website's names
stock const char g_sLookAmounts[][] = { "off", "light", "normal", "heavy" };
stock const char g_sLookLights[][] = { "very dark", "dark", "dusky", "dim", "a little dim", "as the map", "a little bright", "bright", "very bright" };
stock const char g_sLookColors[][] = { "", "autumn", "dusk", "night", "storm", "summer", "winter", "storm night", "winter night" };
stock const char g_sLookColorTitles[][] = { "none", "autumn", "dusk", "night", "storm", "summer", "winter", "stormy night", "winter night" };
stock const char g_sLookFogTitles[][] =
{
	"Black", "Night blue", "Ghost Town blue", "Nightfall green", "Storm grey", "Grey", "Light grey", "White",
	"Sky blue", "Deep blue", "Purple", "Pink", "Dark red", "Orange", "Sand", "Green"
};
stock const int g_iLookFogColors[][3] =
{
	{ 4, 5, 8 }, { 14, 20, 34 }, { 23, 39, 51 }, { 53, 60, 56 }, { 58, 64, 72 }, { 110, 116, 122 }, { 190, 198, 204 }, { 226, 232, 238 },
	{ 168, 196, 230 }, { 40, 62, 120 }, { 96, 58, 128 }, { 214, 150, 180 }, { 84, 28, 28 }, { 190, 126, 66 }, { 180, 150, 106 }, { 70, 104, 62 }
};
stock const char g_sLookFarTitles[][] = { "very near", "near", "middle", "far", "very far" };
stock const float g_flLookFar[] = { 1500.0, 2500.0, 3500.0, 4500.0, 6000.0 };
stock const int g_iLookThick[] = { 0, 10, 15, 20, 25, 30 };     // percent, 0 = off
stock const int g_iLookStrengths[] = { 25, 50, 75, 100 };       // of the colours

/** A theme of an admin: a mix or a preset, not one of the table. */
stock bool Theme_IsOwn(ThemeId theme)
{
	return view_as<int>(theme) > view_as<int>(Theme_Count);
}

/** Copies a look, all of it. */
stock void Look_Copy(ThemeLook to, ThemeLook from)
{
	strcopy(to.name, sizeof(ThemeLook::name), from.name);
	strcopy(to.title, sizeof(ThemeLook::title), from.title);
	strcopy(to.sky, sizeof(ThemeLook::sky), from.sky);
	strcopy(to.colors, sizeof(ThemeLook::colors), from.colors);
	to.light = from.light;
	to.fogStart = from.fogStart;
	to.fogEnd = from.fogEnd;
	to.fogDensity = from.fogDensity;
	to.strength = from.strength;
	to.rev = from.rev;
	to.version = from.version;
	for (int i = 0; i < 3; i++)
	{
		to.fogColor[i] = from.fogColor[i];
		to.farColor[i] = from.farColor[i];
	}
	for (int i = 0; i < THEME_AIRS; i++)
	{
		to.air[i] = from.air[i];
	}
}

/** How a theme looks: a built-in one, a mix or a preset. */
stock void Look_Of(ThemeId theme, ThemeLook look)
{
	int at = view_as<int>(theme);
	if (Theme_IsOwn(theme))
	{
		Look_Copy(look, g_ThemeOwn[at - view_as<int>(Theme_Count)]);
		return;
	}
	at = theme == Theme_Count ? 0 : at;
	strcopy(look.name, sizeof(ThemeLook::name), g_sThemeNames[at]);
	strcopy(look.title, sizeof(ThemeLook::title), g_sThemeTitles[at]);
	strcopy(look.sky, sizeof(ThemeLook::sky), at == 0 ? THEME_SKY_MAP : g_sThemeSky[at]);
	strcopy(look.colors, sizeof(ThemeLook::colors), g_sThemeColors[at]);
	look.light = g_iThemeLight[at];
	look.fogStart = g_flThemeFogStart[at];
	look.fogEnd = g_flThemeFogEnd[at];
	look.fogDensity = g_flThemeFogDensity[at];
	look.strength = 100;
	look.rev = 0;
	look.version = 0;
	for (int i = 0; i < 3; i++)
	{
		look.fogColor[i] = g_iThemeFogColor[at][i];
		look.farColor[i] = g_iThemeSkyFogColor[at][i];
	}
	for (int i = 0; i < THEME_AIRS; i++)
	{
		look.air[i] = g_iThemeExtra[at] & (1 << i) ? THEME_AIR_NORMAL : 0;
	}
}

/** Puts a look in the place of a mix or a preset; the map notices by its new version. */
stock void Look_Put(ThemeId theme, ThemeLook look)
{
	int at = view_as<int>(theme) - view_as<int>(Theme_Count);
	Look_Copy(g_ThemeOwn[at], look);
	Look_Clamp(g_ThemeOwn[at]);
	g_ThemeOwn[at].version = ++g_iThemeVersions;
}

/** Nothing outside what a map can stand: light enough to see players, fog nobody can hide in, only skies and colours that are there. */
stock void Look_Clamp(ThemeLook look)
{
	if (Look_Sky(look.sky) == -1)
	{
		strcopy(look.sky, sizeof(ThemeLook::sky), THEME_SKY_MAP);
	}
	if (Look_Color(look.colors) == -1)
	{
		look.colors[0] = '\0';
	}
	look.light = Look_Within(look.light, THEME_LIGHT_LOW, THEME_LIGHT_HIGH);
	look.strength = Look_Within(look.strength, g_iLookStrengths[0], 100);
	look.fogDensity = look.fogDensity < 0.0 ? 0.0 : look.fogDensity > THEME_FOG_MAX ? THEME_FOG_MAX : look.fogDensity;
	look.fogEnd = look.fogEnd < THEME_FOG_NEAR ? THEME_FOG_NEAR : look.fogEnd > THEME_FOG_FAR ? THEME_FOG_FAR : look.fogEnd;
	look.fogStart = look.fogStart < -200.0 ? -200.0 : look.fogStart > look.fogEnd - 200.0 ? look.fogEnd - 200.0 : look.fogStart;
	if (look.air[0] > 0 && look.fogDensity < THEME_FOG_FLASH)
	{
		look.fogDensity = THEME_FOG_FLASH;
	}
	for (int i = 0; i < 3; i++)
	{
		look.fogColor[i] = Look_Within(look.fogColor[i], 0, 255);
		look.farColor[i] = Look_Within(look.farColor[i], 0, 255);
	}
	for (int i = 0; i < THEME_AIRS; i++)
	{
		look.air[i] = Look_Within(look.air[i], 0, THEME_AIR_MOST);
	}
}

stock int Look_Within(int value, int low, int high)
{
	return value < low ? low : value > high ? high : value;
}

/** The place of a sky in the list, -1 when it is not there. */
stock int Look_Sky(const char[] sky)
{
	for (int i = 0; i < sizeof(g_sSkyNames); i++)
	{
		if (StrEqual(sky, g_sSkyNames[i]))
		{
			return i;
		}
	}
	return -1;
}

/** ... and of a set of colours. */
stock int Look_Color(const char[] colors)
{
	for (int i = 0; i < sizeof(g_sLookColors); i++)
	{
		if (StrEqual(colors, g_sLookColors[i]))
		{
			return i;
		}
	}
	return -1;
}

/** The choice in `list` closest to `value`. */
stock int Look_Nearest(int value, const int[] list, int count)
{
	int best = 0;
	for (int i = 1; i < count; i++)
	{
		int now = list[i] - value, was = list[best] - value;
		best = (now < 0 ? -now : now) < (was < 0 ? -was : was) ? i : best;
	}
	return best;
}

/** The place of the distance of a fog in g_flLookFar. */
stock int Look_FarStep(float end)
{
	int best = 0;
	for (int i = 1; i < sizeof(g_flLookFar); i++)
	{
		best = FloatAbs(g_flLookFar[i] - end) < FloatAbs(g_flLookFar[best] - end) ? i : best;
	}
	return best;
}

/** The next distance of the fog; it starts close to the player. */
stock void Look_NextFar(ThemeLook look)
{
	look.fogEnd = g_flLookFar[(Look_FarStep(look.fogEnd) + 1) % sizeof(g_flLookFar)];
	look.fogStart = look.fogEnd * 0.05;
}

/** The next strength of the fog, off after the strongest. A look that had none gets a distance too. */
stock void Look_NextThick(ThemeLook look)
{
	int step = (Look_Nearest(RoundToNearest(look.fogDensity * 100.0), g_iLookThick, sizeof(g_iLookThick)) + 1) % sizeof(g_iLookThick);
	look.fogDensity = float(g_iLookThick[step]) / 100.0;
	if (look.fogEnd < THEME_FOG_NEAR)
	{
		look.fogEnd = g_flLookFar[2];
		look.fogStart = look.fogEnd * 0.05;
	}
}

/** The name of a fog colour from the list, or its three numbers. */
stock void Look_FogTitle(const int color[3], char[] title, int maxlen)
{
	for (int i = 0; i < sizeof(g_iLookFogColors); i++)
	{
		if (color[0] == g_iLookFogColors[i][0] && color[1] == g_iLookFogColors[i][1] && color[2] == g_iLookFogColors[i][2])
		{
			strcopy(title, maxlen, g_sLookFogTitles[i]);
			return;
		}
	}
	Format(title, maxlen, "its own (%d %d %d)", color[0], color[1], color[2]);
}

/** "#rrggbb" of the website to three numbers. */
stock void Look_FromHex(const char[] hex, int color[3])
{
	char digits[8];
	strcopy(digits, sizeof(digits), hex);
	ReplaceString(digits, sizeof(digits), "#", "");
	int all = StringToInt(digits, 16);
	color[0] = (all >> 16) & 255;
	color[1] = (all >> 8) & 255;
	color[2] = all & 255;
}

stock void Look_ToHex(const int color[3], char[] hex, int maxlen)
{
	Format(hex, maxlen, "#%02x%02x%02x", color[0], color[1], color[2]);
}

/** The place of the preset of that name, or of a free one for ""; -1 when there is none. */
stock int Look_PresetSlot(const char[] name)
{
	for (int i = THEME_PRESET; i < THEME_PRESET + THEME_PRESETS; i++)
	{
		if (StrEqual(g_ThemeOwn[i - view_as<int>(Theme_Count)].name, name, false))
		{
			return i;
		}
	}
	return -1;
}

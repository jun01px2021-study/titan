// titan-seasonal: the tables of the map themes (titantf/titan#330, #1857), a line for
// each theme in every table, in the order of ThemeId. What they mean and the code that
// reads them is in themes_pure.sp, which includes this file. Ghost Town, Nightfall,
// Double Cross and Harvest night have the sky and the fog colours of those maps.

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
	"windy",
	"ghosttown",
	"nightfall",
	"doublecross",
	"rainy",
	"rainynight",
	"sunshower",
	"fireflies",
	"dusk",
	"spring",
	"winter",
	"harvestnight",
	"halloweennight",
	"pyroland",
	"rainbow",
	"island"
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
	"Windy and dusty", // windy
	"Ghost Town", // ghosttown
	"Nightfall", // nightfall
	"Double Cross", // doublecross
	"Rainy", // rainy
	"Rainy night", // rainynight
	"Sun shower", // sunshower
	"Fireflies", // fireflies
	"Dusk", // dusk
	"Spring", // spring
	"Winter", // winter
	"Harvest night", // harvestnight
	"Halloween night", // halloweennight
	"Pyroland", // pyroland
	"Rainbow", // rainbow
	"Island"  // island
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
	"sky_granary_01", // autumn
	"sky_day02_05", // frosty
	"sky_trainyard_01", // windy
	"sky_night_01", // ghosttown
	"sky_alpinestorm_01", // nightfall
	"sky_nightfall_01", // doublecross
	"sky_wasteland02", // rainy
	"sky_day01_09", // rainynight
	"sky_tf2_04", // sunshower
	"sky_night_01", // fireflies
	"sky_day03_06", // dusk
	"sky_hydro_01", // spring
	"sky_morningsnow_01", // winter
	"sky_harvest_night_01", // harvestnight
	"sky_halloween_night2014_01", // halloweennight
	"sky_titan_pyroland_01", // pyroland
	"sky_rainbow_01", // rainbow
	"sky_island_01"  // island
};
stock const int g_iThemeLight[] = // a map with a weak sun keeps its own; 'h' to 'k' are darker than their letter (Theme_LightStyle)
{
	THEME_LIGHT_MAP, // none
	'i', // night
	'k', // storm
	'l', // foggy
	THEME_LIGHT_MAP, // sunset
	'l', // blizzard
	'h', // stormynight
	'i', // snowynight
	'i', // mistynight
	'i', // spooky
	'j', // twilight
	'p', // summer
	THEME_LIGHT_MAP, // autumn
	'n', // frosty
	'l', // windy
	'h', // ghosttown
	'i', // nightfall
	'h', // doublecross
	'l', // rainy
	'i', // rainynight
	'p', // sunshower
	'i', // fireflies
	'j', // dusk
	'n', // spring
	'l', // winter
	'i', // harvestnight
	'i', // halloweennight
	'p', // pyroland
	'o', // rainbow
	'n'  // island
};
stock const int g_iThemeFogColor[][3] =
{
	{ 0, 0, 0 }, // none
	{ 4, 5, 8 }, // night
	{ 30, 33, 36 }, // storm
	{ 196, 204, 210 }, // foggy
	{ 121, 64, 86 }, // sunset
	{ 206, 216, 226 }, // blizzard
	{ 6, 7, 9 }, // stormynight
	{ 58, 68, 92 }, // snowynight
	{ 88, 100, 112 }, // mistynight
	{ 64, 34, 88 }, // spooky
	{ 112, 68, 122 }, // twilight
	{ 240, 214, 160 }, // summer
	{ 190, 126, 66 }, // autumn
	{ 168, 196, 230 }, // frosty
	{ 180, 150, 106 }, // windy
	{ 23, 39, 51 }, // ghosttown
	{ 53, 60, 56 }, // nightfall
	{ 16, 18, 20 }, // doublecross
	{ 120, 134, 140 }, // rainy
	{ 14, 20, 26 }, // rainynight
	{ 190, 206, 220 }, // sunshower
	{ 8, 10, 12 }, // fireflies
	{ 70, 44, 44 }, // dusk
	{ 200, 210, 230 }, // spring
	{ 112, 146, 190 }, // winter
	{ 96, 66, 94 }, // harvestnight
	{ 60, 36, 20 }, // halloweennight
	{ 190, 230, 230 }, // pyroland
	{ 170, 210, 200 }, // rainbow
	{ 190, 196, 204 }  // island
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
	200.0, // windy
	0.0, // ghosttown
	0.0, // nightfall
	600.0, // doublecross
	200.0, // rainy
	200.0, // rainynight
	600.0, // sunshower
	400.0, // fireflies
	300.0, // dusk
	600.0, // spring
	200.0, // winter
	100.0, // harvestnight
	200.0, // halloweennight
	600.0, // pyroland
	600.0, // rainbow
	600.0  // island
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
	3000.0, // windy
	4500.0, // ghosttown
	5000.0, // nightfall
	5000.0, // doublecross
	4000.0, // rainy
	3500.0, // rainynight
	6000.0, // sunshower
	4500.0, // fireflies
	4500.0, // dusk
	6000.0, // spring
	4000.0, // winter
	5000.0, // harvestnight
	3500.0, // halloweennight
	6000.0, // pyroland
	6000.0, // rainbow
	6000.0  // island
};
stock const float g_flThemeFogDensity[] =
{
	0.0, // none
	0.30, // night
	0.30, // storm
	0.30, // foggy
	0.25, // sunset
	0.30, // blizzard
	0.30, // stormynight
	0.25, // snowynight
	0.30, // mistynight
	0.30, // spooky
	0.28, // twilight
	0.0, // summer: no fog
	0.0, // autumn: no fog
	0.25, // frosty
	0.28, // windy
	0.30, // ghosttown
	0.30, // nightfall
	0.30, // doublecross
	0.25, // rainy
	0.30, // rainynight
	0.0, // sunshower: no fog
	0.25, // fireflies
	0.28, // dusk
	0.0, // spring: no fog
	0.25, // winter
	0.30, // harvestnight
	0.28, // halloweennight
	0.0, // pyroland: no fog
	0.0, // rainbow: no fog
	0.0  // island: no fog
};
stock const int g_iThemeSkyFogColor[][3] = // the far hills behind the map
{
	{ 0, 0, 0 }, // none
	{ 30, 33, 36 }, // night
	{ 58, 64, 72 }, // storm
	{ 190, 198, 204 }, // foggy
	{ 65, 25, 25 }, // sunset
	{ 180, 190, 200 }, // blizzard
	{ 30, 33, 36 }, // stormynight
	{ 40, 48, 66 }, // snowynight
	{ 56, 64, 74 }, // mistynight
	{ 44, 24, 62 }, // spooky
	{ 70, 42, 80 }, // twilight
	{ 226, 206, 164 }, // summer
	{ 150, 104, 64 }, // autumn
	{ 170, 194, 222 }, // frosty
	{ 166, 140, 104 }, // windy
	{ 40, 44, 54 }, // ghosttown
	{ 67, 67, 82 }, // nightfall
	{ 16, 18, 20 }, // doublecross
	{ 150, 162, 164 }, // rainy
	{ 22, 32, 40 }, // rainynight
	{ 190, 206, 220 }, // sunshower
	{ 30, 33, 36 }, // fireflies
	{ 52, 30, 30 }, // dusk
	{ 200, 210, 230 }, // spring
	{ 150, 170, 200 }, // winter
	{ 70, 46, 70 }, // harvestnight
	{ 48, 32, 24 }, // halloweennight
	{ 190, 230, 230 }, // pyroland
	{ 170, 210, 200 }, // rainbow
	{ 190, 196, 204 }  // island
};
stock const int g_iThemeExtra[] =
{
	0, // none
	0, // night
	THEME_LIGHTNING | THEME_RAINS, // storm
	0, // foggy
	0, // sunset
	THEME_SNOWS, // blizzard
	THEME_LIGHTNING | THEME_RAINS, // stormynight
	THEME_SNOWS, // snowynight
	THEME_MIST, // mistynight
	0, // spooky
	0, // twilight
	0, // summer
	THEME_LEAVES, // autumn
	0, // frosty
	THEME_DUST, // windy
	0, // ghosttown
	0, // nightfall
	0, // doublecross
	THEME_RAINS, // rainy
	THEME_RAINS, // rainynight
	THEME_RAINS, // sunshower
	THEME_FIREFLIES, // fireflies
	0, // dusk
	0, // spring
	THEME_SNOWS, // winter
	THEME_LEAVES, // harvestnight
	THEME_MIST, // halloweennight
	0, // pyroland
	0, // rainbow
	0  // island
};
stock const char g_sThemeColors[][] = // its colour files (themes_color.sp), at most THEME_COLOR_MOST with a space between
{
	"", // none
	"night", // night
	"storm", // storm
	"", // foggy
	"dusk", // sunset
	"winter", // blizzard
	"storm night", // stormynight
	"winter night", // snowynight
	"winter night", // mistynight
	"dusk", // spooky
	"dusk", // twilight
	"summer", // summer
	"autumn", // autumn
	"winter", // frosty
	"", // windy
	"night", // ghosttown
	"night", // nightfall
	"night", // doublecross
	"", // rainy
	"night", // rainynight
	"summer", // sunshower
	"dusk", // fireflies
	"dusk", // dusk
	"", // spring
	"winter", // winter
	"dusk", // harvestnight
	"night", // halloweennight
	"summer", // pyroland
	"", // rainbow
	""  // island
};
// Skies of our own: small text files over pictures that TF2 ships but shows only through Pyrovision goggles.
stock const char g_sThemeOwnSkies[][] = { "sky_titan_pyroland_01", "sky_titan_pyroland_02", "sky_titan_pyroland_03", "sky_titan_pyroland_04" };
stock const char g_sThemeOwnSides[][] = { "rt", "lf", "ft", "bk", "up", "dn" };
stock const char g_sThemeColorFiles[][] = { "autumn", "dusk", "night", "storm", "summer", "winter" };
stock const char g_sThemeColorPaths[][] = { "autumn", "dusk2", "night2", "storm", "summer", "winter" }; // the files they are in

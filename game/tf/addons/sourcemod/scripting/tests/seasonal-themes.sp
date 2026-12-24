// The themes of a map of titan-seasonal (titan-seasonal/themes_pure.sp,
// titantf/titan#330, #1768): the table, who chooses, the maps that are night already and the
// hours of New Year's night. Part of test-titan-seasonal.sp.

#define TEST_NIGHT_UTC 1798761600 // 2027-01-01 00:00 UTC

void Themes_RunTests()
{
	Tests_Run("Themes: the table", Test_ThemeTable);
	Tests_Run("Themes: their colours and what falls", Test_ThemeColors);
	Tests_Run("Themes: what an admin can choose", Test_ThemeChoices);
	Tests_Run("Themes: who goes first", Test_ThemeOrder);
	Tests_Run("Themes: what a Weather Machine offers", Test_ThemeItem);
	Tests_Run("Themes: random", Test_ThemeRandom);
	Tests_Run("Themes: maps that are night already", Test_ThemeNightSkies);
	Tests_Run("Themes: the light of a map", Test_ThemeLight);
	Tests_Run("Themes: the hours of New Year's night", Test_ThemeNightHours);
	Tests_Run("Themes: night falls on a running map", Test_ThemeNightFade);
}

void Test_ThemeTable()
{
	int count = view_as<int>(Theme_Count);
	AssertTrue("a line for each theme in every table", sizeof(g_sThemeNames) == count && sizeof(g_sThemeSky) == count
		&& sizeof(g_iThemeLight) == count && sizeof(g_sThemeTitles) == count && sizeof(g_iThemeFogColor) == count
		&& sizeof(g_flThemeFogStart) == count && sizeof(g_flThemeFogEnd) == count && sizeof(g_flThemeFogDensity) == count
		&& sizeof(g_iThemeSkyFogColor) == count && sizeof(g_iThemeExtra) == count && sizeof(g_sThemeColors) == count);
	for (int i = 1; i < count; i++)
	{
		AssertTrue("a name that fits its buffers", g_sThemeNames[i][0] != '\0' && strlen(g_sThemeNames[i]) <= 15);
		AssertEq("found by it", view_as<int>(Theme_ByName(g_sThemeNames[i])), i);
		AssertEq("a sky", StrContains(g_sThemeSky[i], "sky_"), 0);
		AssertTrue("a title that fits a menu line", g_sThemeTitles[i][0] != '\0' && strlen(g_sThemeTitles[i]) <= 24);
		AssertTrue("a sky of ours", Theme_IsOurSky(g_sThemeSky[i]));
		AssertTrue("light enough to see players", g_iThemeLight[i] >= 'h' && g_iThemeLight[i] <= 'p');
		AssertTrue("nobody can hide in the fog", g_flThemeFogDensity[i] <= THEME_FOG_MAX);
		AssertTrue("it starts before it ends", g_flThemeFogStart[i] < g_flThemeFogEnd[i]);
	}
	AssertEq("none is no theme", view_as<int>(Theme_ByName("none")), 0);
	AssertEq("nor is a wrong name", view_as<int>(Theme_ByName("nigh")), 0);
	AssertTrue("both storms have lightning", Theme_Has(Theme_Storm, THEME_LIGHTNING) && Theme_Has(Theme_StormyNight, THEME_LIGHTNING));
	AssertTrue("it snows in both snow themes", Theme_Has(Theme_Blizzard, THEME_SNOWS) && Theme_Has(Theme_SnowyNight, THEME_SNOWS));
	AssertFalse("the map's own look has nothing extra", Theme_Has(Theme_None, THEME_LIGHTNING | THEME_SNOWS));
	AssertEq("capitals do not matter", view_as<int>(Theme_ByName("Night")), view_as<int>(Theme_Night));
	AssertTrue("the night's own sky is a night sky", Theme_IsNightSky(g_sThemeSky[Theme_Night]));
}

void Test_ThemeColors()
{
	char files[THEME_COLOR_MOST][16];
	for (int i = 0; i < view_as<int>(Theme_Count); i++)
	{
		int count = Theme_ColorFiles(view_as<ThemeId>(i), files);
		AssertTrue("no more than fit", count <= THEME_COLOR_MOST);
		for (int j = 0; j < count; j++)
		{
			bool known = false;
			for (int k = 0; k < sizeof(g_sThemeColorFiles); k++)
			{
				known = known || StrEqual(files[j], g_sThemeColorFiles[k]);
			}
			AssertTrue(files[j], known);
		}
	}
	AssertEq("the map's own look has none", Theme_ColorFiles(Theme_None, files), 0);
	AssertEq("one for autumn", Theme_ColorFiles(Theme_Autumn, files), 1);
	AssertStrEq("its own", files[0], "autumn");
	AssertEq("two for a stormy night", Theme_ColorFiles(Theme_StormyNight, files), 2);
	AssertStrEq("the storm's", files[0], "storm");
	AssertStrEq("and the night's", files[1], "night");
	AssertTrue("it rains in both storms", Theme_Has(Theme_Storm, THEME_RAINS) && Theme_Has(Theme_StormyNight, THEME_RAINS));
	AssertTrue("leaves fall in autumn", Theme_Has(Theme_Autumn, THEME_LEAVES));
	AssertFalse("clear air in autumn and summer", Theme_HasFog(Theme_Autumn) || Theme_HasFog(Theme_Summer) || Theme_HasFog(Theme_None));
	AssertTrue("fog at night", Theme_HasFog(Theme_Night));
	AssertTrue("each has its own in the air", Theme_Has(Theme_Fireflies, THEME_FIREFLIES) && Theme_Has(Theme_MistyNight, THEME_MIST) && Theme_Has(Theme_Windy, THEME_DUST));
	char sky[64];
	Theme_SkyForAll(Theme_GhostTown, sky, sizeof(sky));
	AssertStrEq("Ghost Town's sky", sky, "sky_night_01");
	AssertFalse("comes with the game", Theme_SkyIsOwn(Theme_GhostTown) || Theme_SkyIsOwn(Theme_None));
	AssertTrue("Pyroland's is a download", Theme_SkyIsOwn(Theme_Pyroland));
	Theme_SkyForAll(Theme_Pyroland, sky, sizeof(sky));
	AssertStrEq("so the server has one of the game", sky, "sky_rainbow_01");
}

void Test_ThemeChoices()
{
	char name[16];
	for (int i = 0; i < THEME_CHOICES; i++)
	{
		Theme_ChoiceName(i, name, sizeof(name));
		AssertEq(name, Theme_ChoiceByName(name), i);
	}
	AssertEq("off is the map's own look", Theme_ChoiceByName("off"), 0);
	AssertEq("random", Theme_ChoiceByName("random"), THEME_RANDOM);
	AssertEq("a wrong name", Theme_ChoiceByName("nigh"), THEME_UNSET);
	AssertEq("an empty one, from the saved file", Theme_ChoiceByName(""), THEME_UNSET);
	Theme_ChoiceName(THEME_UNSET, name, sizeof(name));
	AssertStrEq("nobody chose is saved as nothing", name, "");
	char title[32];
	Theme_ChoiceTitle(THEME_RANDOM, title, sizeof(title));
	AssertStrEq("its title", title, "Random");
	Theme_ChoiceTitle(0, title, sizeof(title));
	AssertStrEq("the title of off", title, "The map's own look");
	AssertFalse("the map's sky is not ours", Theme_IsOurSky("sky_badlands_01") || Theme_IsOurSky(""));
}

void Test_ThemeOrder()
{
	ThemeFrom from;
	int night = view_as<int>(Theme_Night);
	int storm = view_as<int>(Theme_Storm);
	int foggy = view_as<int>(Theme_Foggy);
	AssertEq("nobody chose", Theme_Choose(THEME_UNSET, false, THEME_UNSET, THEME_UNSET, THEME_UNSET, from), 0);
	AssertEq("and says so", view_as<int>(from), view_as<int>(ThemeFrom_Nobody));
	AssertEq("every map", Theme_Choose(THEME_UNSET, false, THEME_UNSET, storm, THEME_UNSET, from), storm);
	AssertEq("this map goes before it", Theme_Choose(THEME_UNSET, false, foggy, storm, THEME_UNSET, from), foggy);
	AssertEq("its own look too", Theme_Choose(THEME_UNSET, false, 0, storm, THEME_UNSET, from), 0);
	AssertEq("because it is saved for it", view_as<int>(from), view_as<int>(ThemeFrom_Map));
	AssertEq("New Year's Eve goes before both", Theme_Choose(THEME_UNSET, true, foggy, storm, THEME_UNSET, from), night);
	AssertEq("because of the date", view_as<int>(from), view_as<int>(ThemeFrom_Date));
	AssertEq("an admin goes before all", Theme_Choose(foggy, true, storm, storm, THEME_UNSET, from), foggy);
	AssertEq("also with the map's own look", Theme_Choose(0, true, storm, storm, THEME_UNSET, from), 0);
	AssertEq("because of the admin", view_as<int>(from), view_as<int>(ThemeFrom_Admin));
	AssertEq("a Weather Machine when nobody chose", Theme_Choose(THEME_UNSET, false, THEME_UNSET, THEME_UNSET, storm, from), storm);
	AssertEq("and says so too", view_as<int>(from), view_as<int>(ThemeFrom_Item));
	AssertEq("every map goes before it", Theme_Choose(THEME_UNSET, false, THEME_UNSET, foggy, storm, from), foggy);
	AssertEq("this map too, with its own look", Theme_Choose(THEME_UNSET, false, 0, THEME_UNSET, storm, from), 0);
	AssertEq("and New Year's Eve", Theme_Choose(THEME_UNSET, true, THEME_UNSET, THEME_UNSET, storm, from), night);
	AssertEq("and an admin", Theme_Choose(foggy, false, THEME_UNSET, THEME_UNSET, storm, from), foggy);
}

void Test_ThemeItem()
{
	static const ThemeId out[] = { Theme_None, Theme_Foggy, Theme_Blizzard, Theme_StormyNight, Theme_MistyNight, Theme_GhostTown, Theme_DoubleCross, Theme_Count };
	int count = 0;
	for (int i = 1; i < view_as<int>(Theme_Count); i++)
	{
		if (Theme_ForItem(view_as<ThemeId>(i), false))
		{
			count++;
			AssertTrue("light enough, and no fog that hides anyone", g_iThemeLight[i] >= THEME_ITEM_LIGHT && g_flThemeFogEnd[i] >= THEME_ITEM_FOG);
		}
	}
	AssertEq("23 themes", count, 23);
	for (int i = 0; i < sizeof(out); i++)
	{
		AssertFalse("not this one", Theme_ForItem(out[i], false));
	}
	AssertTrue("Night on a day map", Theme_ForItem(Theme_Night, false));
	AssertFalse("but not where it is night already", Theme_ForItem(Theme_Night, true));
	AssertTrue("the others are fine there", Theme_ForItem(Theme_Sunset, true));
}

void Test_ThemeRandom()
{
	for (int roll = 0; roll < 20; roll++)
	{
		ThemeId theme = Theme_Random(roll, Theme_Storm, true);
		AssertTrue("a theme", theme > Theme_None && theme < Theme_Count);
		AssertTrue("not the last one, no night on a night map", theme != Theme_Storm && theme != Theme_Night);
	}
	AssertEq("all of them can come", view_as<int>(Theme_Random(0, Theme_None, false)), view_as<int>(Theme_Night));
	AssertTrue("each its own", Theme_Random(1, Theme_None, false) != Theme_Random(2, Theme_None, false));
}

void Test_ThemeNightSkies()
{
	static const char night[][] = { "sky_night_01", "sky_nightfall_01", "sky_halloween", "sky_halloween_night2014_01", "sky_harvest_night_01", "sky_midnight_02", "SKY_BLACK" };
	static const char day[][] = { "sky_tf2_04", "sky_hydro_01", "sky_goldnight_01", "sky_dusk_01", "sky_alpinestorm_01", "sky_morningsnow_01", "" };
	for (int i = 0; i < sizeof(night); i++)
	{
		AssertTrue(night[i], Theme_IsNightSky(night[i]));
	}
	for (int i = 0; i < sizeof(day); i++)
	{
		AssertFalse(day[i], Theme_IsNightSky(day[i]));
	}
}

void Test_ThemeLight()
{
	AssertEq("the sun's brightness", Theme_SunBrightness("255 240 200 500"), 500);
	AssertEq("a light without one", Theme_SunBrightness("255 240 200"), -1);
	AssertEq("no light at all", Theme_SunBrightness(""), -1);
	AssertEq("a sunny map gets darker", Theme_LightFor(Theme_Night, 500), 'i');
	AssertEq("a dim map keeps its light", Theme_LightFor(Theme_Night, 60), THEME_LIGHT_MAP);
	AssertEq("so does one without a sun", Theme_LightFor(Theme_Night, -1), THEME_LIGHT_MAP);
	AssertEq("in a storm too", Theme_LightFor(Theme_Storm, 60), THEME_LIGHT_MAP);
	int light = THEME_LIGHT_MAP;
	int steps = 0;
	while (light != 'i' && steps < 26)
	{
		light = Theme_LightStep(light, 'i');
		steps++;
	}
	AssertEq("one letter at a time", steps, THEME_LIGHT_MAP - 'i');
	AssertEq("and it stays there", Theme_LightStep(light, 'i'), 'i');
	AssertEq("and back", Theme_LightStep(light, THEME_LIGHT_MAP), 'j');
}

void Test_ThemeNightHours()
{
	int from, until;
	Theme_NightWindow(TEST_NIGHT_UTC - 5 * 86400, from, until);
	AssertEq("from 31 December 09:00 UTC", from, TEST_NIGHT_UTC - 15 * 3600);
	AssertEq("until the show at UTC-12 is over", until, TEST_NIGHT_UTC + 12 * 3600 + NY_LINGER_MAX);
	AssertFalse("day at 08:59 UTC", Theme_NightHours(from - 1));
	AssertTrue("night at 09:00", Theme_NightHours(from));
	AssertTrue("at the turn of the year", Theme_NightHours(TEST_NIGHT_UTC - 1) && Theme_NightHours(TEST_NIGHT_UTC));
	AssertTrue("in the last show", Theme_NightHours(until - 1));
	AssertFalse("and then it is over", Theme_NightHours(until));
	AssertFalse("not on Christmas Day", Theme_NightHours(TEST_NIGHT_UTC - 7 * 86400));
	AssertTrue("a year later too", Theme_NightHours(TEST_NIGHT_UTC + 365 * 86400 - 3600));
}

void Test_ThemeNightFade()
{
	int first = TEST_NIGHT_UTC - NY_FIRST_ZONE * 3600;
	AssertFalse("still day 11 minutes before the first midnight", Theme_NightFadeDue(first - 11 * 60));
	AssertTrue("night falls 10 minutes before it", Theme_NightFadeDue(first - THEME_NIGHT_FADE));
	AssertTrue("until the last second", Theme_NightFadeDue(first - 1));
	AssertFalse("half an hour after it the next is far off", Theme_NightFadeDue(first + 1800));
	AssertTrue("and then again", Theme_NightFadeDue(first + 3600 - THEME_NIGHT_FADE));
	int last = TEST_NIGHT_UTC - NY_LAST_ZONE * 3600;
	AssertTrue("before the last one", Theme_NightFadeDue(last - 60));
	AssertFalse("not after it", Theme_NightFadeDue(last));
}

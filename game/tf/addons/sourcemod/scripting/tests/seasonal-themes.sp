// The themes of a map of titan-seasonal (titan-seasonal/themes_pure.sp,
// titantf/titan#330, #1768): the table, who chooses, the maps that are night already and the
// hours of New Year, when every map has Twilight. Part of test-titan-seasonal.sp.

#define TEST_NIGHT_UTC 1798761600 // 2027-01-01 00:00 UTC

void Themes_RunTests()
{
	Tests_Run("Themes: the table", Test_ThemeTable);
	Tests_Run("Themes: their colours and what falls", Test_ThemeColors);
	Tests_Run("Themes: what an admin can choose", Test_ThemeChoices);
	Tests_Run("Themes: the lists of Customize", Test_ThemeLists);
	Tests_Run("Themes: a mix of one's own", Test_ThemeMix);
	Tests_Run("Themes: saved presets", Test_ThemePresets);
	Tests_Run("Themes: who goes first", Test_ThemeOrder);
	Tests_Run("Themes: what a Weather Machine offers", Test_ThemeItem);
	Tests_Run("Themes: random", Test_ThemeRandom);
	Tests_Run("Themes: maps that are night already", Test_ThemeNightSkies);
	Tests_Run("Themes: the light of a map", Test_ThemeLight);
	Tests_Run("Themes: the hours of New Year", Test_ThemeNightHours);
	Tests_Run("Themes: Twilight beats every choice at New Year", Test_ThemeNewYear);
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
	AssertFalse("the map's sky is not ours", Theme_IsOurSky("sky_of_some_map") || Theme_IsOurSky("map") || Theme_IsOurSky(""));
}

void Test_ThemeLists()
{
	int skies = sizeof(g_sSkyNames);
	AssertTrue("a title and a group for each sky", sizeof(g_sSkyTitles) == skies && sizeof(g_iSkyGroup) == skies);
	for (int i = 0; i < skies; i++)
	{
		AssertEq(g_sSkyNames[i], Look_Sky(g_sSkyNames[i]), i); // twice in the list would find the first
		AssertTrue("a title that fits a menu line", g_sSkyTitles[i][0] != '\0' && strlen(g_sSkyTitles[i]) <= 40);
		AssertTrue("a group that is there", g_iSkyGroup[i] >= 0 && g_iSkyGroup[i] < sizeof(g_sSkyGroups));
		AssertEq("only the map's own is in the first", view_as<int>(g_iSkyGroup[i] == 0), view_as<int>(i == 0));
	}
	AssertEq("nine lights, the sixth is the map's", THEME_LIGHT_LOW + sizeof(g_sLookLights) - 1, THEME_LIGHT_HIGH);
	AssertEq("a title for each set of colours", sizeof(g_sLookColorTitles), sizeof(g_sLookColors));
	AssertEq("... for each colour of the fog", sizeof(g_sLookFogTitles), sizeof(g_iLookFogColors));
	AssertEq("... for each distance", sizeof(g_sLookFarTitles), sizeof(g_flLookFar));
	AssertTrue("... and for all that can be in the air", sizeof(g_sLookAirTitles) == THEME_AIRS && sizeof(g_sLookAirKeys) == THEME_AIRS);
	AssertEq("the presets fit", THEME_PRESET + THEME_PRESETS - view_as<int>(Theme_Count), THEME_OWN);
	for (int i = 0; i < view_as<int>(Theme_Count); i++)
	{
		ThemeLook look;
		Look_Of(view_as<ThemeId>(i), look);
		AssertTrue(look.name, Look_Sky(look.sky) != -1 && Look_Color(look.colors) != -1);
	}
}

void Test_ThemeMix()
{
	ThemeLook look, got;
	Look_Of(Theme_None, look);
	strcopy(look.name, sizeof(ThemeLook::name), THEME_MIX_NAME);
	look.air[THEME_AIR_SNOW] = 3;
	look.air[0] = 1;
	Look_Put(THEME_MIX, look);
	Look_Of(THEME_MIX, got);
	AssertStrEq("it keeps the map's sky", got.sky, THEME_SKY_MAP);
	AssertTrue("lightning brings the fog it glows in", got.fogDensity >= THEME_FOG_FLASH && Theme_HasFog(THEME_MIX));
	AssertTrue("snow and lightning", Theme_Has(THEME_MIX, THEME_SNOWS) && Theme_Has(THEME_MIX, THEME_LIGHTNING));
	AssertFalse("no rain", Theme_Has(THEME_MIX, THEME_RAINS));
	int version = got.version;
	strcopy(look.sky, sizeof(ThemeLook::sky), "sky_of_some_map");
	strcopy(look.colors, sizeof(ThemeLook::colors), "pink");
	look.light = 'a';
	look.fogDensity = 1.0;
	look.fogEnd = 10.0;
	look.strength = 900;
	look.air[THEME_AIR_SNOW] = 9;
	Look_Put(THEME_MIX, look);
	Look_Of(THEME_MIX, got);
	AssertTrue("a change is noticed", got.version != version);
	AssertStrEq("a sky nobody has is the map's", got.sky, THEME_SKY_MAP);
	AssertStrEq("colours that are not there are none", got.colors, "");
	AssertEq("never too dark to see players", got.light, THEME_LIGHT_LOW);
	AssertTrue("nobody can hide in the fog", got.fogDensity <= THEME_FOG_MAX && got.fogEnd >= THEME_FOG_NEAR && got.fogStart < got.fogEnd);
	AssertEq("the strength", got.strength, 100);
	AssertEq("the amount", got.air[THEME_AIR_SNOW], THEME_AIR_MOST);
	AssertEq("a dark mix leaves a dim map alone", Theme_LightFor(THEME_MIX, 60), THEME_LIGHT_MAP);
	look.light = THEME_LIGHT_HIGH;
	Look_Put(THEME_MIX, look);
	AssertEq("a bright one makes it brighter", Theme_LightFor(THEME_MIX, 60), THEME_LIGHT_HIGH);
	AssertEq("its name cannot be chosen", Theme_ChoiceByName(THEME_MIX_NAME), THEME_UNSET);
	int color[3];
	char hex[16];
	Look_FromHex("#17ff33", color);
	AssertTrue("a colour of the website", color[0] == 0x17 && color[1] == 0xff && color[2] == 0x33);
	Look_ToHex(color, hex, sizeof(hex));
	AssertStrEq("and back", hex, "#17ff33");
	Look_NextFar(got);
	AssertTrue("the next distance is one of the list", got.fogEnd == g_flLookFar[Look_FarStep(got.fogEnd)]);
	got.fogDensity = 0.30;
	Look_NextThick(got);
	AssertTrue("off after the strongest", got.fogDensity == 0.0);
}

void Test_ThemePresets()
{
	int slot = Look_PresetSlot("");
	AssertEq("the first free place", slot, THEME_PRESET);
	AssertEq("not there yet", Theme_ChoiceByName("woods"), THEME_UNSET);
	ThemeLook look;
	Look_Of(Theme_GhostTown, look);
	strcopy(look.name, sizeof(ThemeLook::name), "woods");
	strcopy(look.title, sizeof(ThemeLook::title), "Quiet woods");
	Look_Put(view_as<ThemeId>(slot), look);
	AssertEq("chosen by its name", Theme_ChoiceByName("Woods"), slot);
	char text[32];
	Theme_ChoiceName(slot, text, sizeof(text));
	AssertStrEq("saved under it", text, "woods");
	Theme_ChoiceTitle(slot, text, sizeof(text));
	AssertStrEq("shown with its title", text, "Quiet woods");
	AssertTrue("it looks like what it was made from", Theme_HasFog(view_as<ThemeId>(slot)) == Theme_HasFog(Theme_GhostTown));
	AssertTrue("the next one gets another place", Look_PresetSlot("") != slot);
	AssertFalse("a Weather Machine has only ours", Theme_ForItem(view_as<ThemeId>(slot), false));
	g_ThemeOwn[slot - view_as<int>(Theme_Count)].name[0] = '\0';
	AssertEq("gone", Theme_ChoiceByName("woods"), THEME_UNSET);
}

void Test_ThemeOrder()
{
	ThemeFrom from;
	int twilight = view_as<int>(Theme_Twilight);
	int storm = view_as<int>(Theme_Storm);
	int foggy = view_as<int>(Theme_Foggy);
	AssertEq("nobody chose", Theme_Choose(THEME_UNSET, false, THEME_UNSET, THEME_UNSET, THEME_UNSET, from), 0);
	AssertEq("and says so", view_as<int>(from), view_as<int>(ThemeFrom_Nobody));
	AssertEq("every map", Theme_Choose(THEME_UNSET, false, THEME_UNSET, storm, THEME_UNSET, from), storm);
	AssertEq("this map goes before it", Theme_Choose(THEME_UNSET, false, foggy, storm, THEME_UNSET, from), foggy);
	AssertEq("its own look too", Theme_Choose(THEME_UNSET, false, 0, storm, THEME_UNSET, from), 0);
	AssertEq("because it is saved for it", view_as<int>(from), view_as<int>(ThemeFrom_Map));
	AssertEq("New Year goes before both", Theme_Choose(THEME_UNSET, true, foggy, storm, THEME_UNSET, from), twilight);
	AssertEq("because of the date", view_as<int>(from), view_as<int>(ThemeFrom_Date));
	AssertEq("an admin goes before what is saved", Theme_Choose(foggy, false, storm, storm, THEME_UNSET, from), foggy);
	AssertEq("also with the map's own look", Theme_Choose(0, false, storm, storm, THEME_UNSET, from), 0);
	AssertEq("because of the admin", view_as<int>(from), view_as<int>(ThemeFrom_Admin));
	AssertEq("a Weather Machine when nobody chose", Theme_Choose(THEME_UNSET, false, THEME_UNSET, THEME_UNSET, storm, from), storm);
	AssertEq("and says so too", view_as<int>(from), view_as<int>(ThemeFrom_Item));
	AssertEq("every map goes before it", Theme_Choose(THEME_UNSET, false, THEME_UNSET, foggy, storm, from), foggy);
	AssertEq("this map too, with its own look", Theme_Choose(THEME_UNSET, false, 0, THEME_UNSET, storm, from), 0);
	AssertEq("and New Year", Theme_Choose(THEME_UNSET, true, THEME_UNSET, THEME_UNSET, storm, from), twilight);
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
	AssertFalse("not yet at 08:59 UTC", Theme_NightHours(from - 1));
	AssertTrue("on at 09:00", Theme_NightHours(from));
	AssertTrue("at the turn of the year", Theme_NightHours(TEST_NIGHT_UTC - 1) && Theme_NightHours(TEST_NIGHT_UTC));
	AssertTrue("in the last show", Theme_NightHours(until - 1));
	AssertFalse("and then it is over", Theme_NightHours(until));
	AssertFalse("not on Christmas Day", Theme_NightHours(TEST_NIGHT_UTC - 7 * 86400));
	AssertTrue("a year later too", Theme_NightHours(TEST_NIGHT_UTC + 365 * 86400 - 3600));
}

/** The theme at that time on a map where this was chosen. */
static int Test_ThemeAt(int now, int hand, int saved, int every, int item)
{
	ThemeFrom from;
	return Theme_Choose(hand, Theme_NightHours(now), saved, every, item, from);
}

void Test_ThemeNewYear()
{
	int from, until;
	Theme_NightWindow(TEST_NIGHT_UTC, from, until);
	int twilight = view_as<int>(Theme_Twilight);
	int storm = view_as<int>(Theme_Storm);
	int own = view_as<int>(Theme_None);
	AssertTrue("Twilight has the sky of Nightfall", StrEqual(g_sThemeSky[Theme_Twilight], "sky_nightfall_01"));
	// A theme, the first preset, random and the map's own look, in each place where a choice can be.
	int choices[4];
	choices[0] = storm;
	choices[1] = THEME_PRESET;
	choices[2] = THEME_RANDOM;
	choices[3] = own;
	int times[4];
	times[0] = from;
	times[1] = TEST_NIGHT_UTC - 1;
	times[2] = TEST_NIGHT_UTC;
	times[3] = until - 1;
	for (int i = 0; i < sizeof(choices); i++)
	{
		int choice = choices[i];
		AssertEq("an admin's choice until New Year begins", Test_ThemeAt(from - 1, choice, THEME_UNSET, THEME_UNSET, THEME_UNSET), choice);
		AssertEq("the saved one of the map too", Test_ThemeAt(from - 1, THEME_UNSET, choice, THEME_UNSET, THEME_UNSET), choice);
		AssertEq("and the one of every map", Test_ThemeAt(from - 1, THEME_UNSET, THEME_UNSET, choice, THEME_UNSET), choice);
		for (int t = 0; t < sizeof(times); t++)
		{
			AssertEq("Twilight beats an admin", Test_ThemeAt(times[t], choice, THEME_UNSET, THEME_UNSET, THEME_UNSET), twilight);
			AssertEq("and what is saved for the map", Test_ThemeAt(times[t], THEME_UNSET, choice, THEME_UNSET, THEME_UNSET), twilight);
			AssertEq("and for every map", Test_ThemeAt(times[t], THEME_UNSET, THEME_UNSET, choice, THEME_UNSET), twilight);
			AssertEq("and all of them together", Test_ThemeAt(times[t], choice, choice, choice, storm), twilight);
		}
		AssertEq("an admin's choice is back when it ends", Test_ThemeAt(until, choice, THEME_UNSET, THEME_UNSET, THEME_UNSET), choice);
		AssertEq("the saved one of the map too", Test_ThemeAt(until, THEME_UNSET, choice, THEME_UNSET, THEME_UNSET), choice);
		AssertEq("and the one of every map", Test_ThemeAt(until, THEME_UNSET, THEME_UNSET, choice, THEME_UNSET), choice);
	}
	AssertEq("a map without a choice has it too", Test_ThemeAt(from, THEME_UNSET, THEME_UNSET, THEME_UNSET, THEME_UNSET), twilight);
	AssertEq("and has its own look after it", Test_ThemeAt(until, THEME_UNSET, THEME_UNSET, THEME_UNSET, THEME_UNSET), own);
	AssertEq("a Weather Machine's theme waits", Test_ThemeAt(from, THEME_UNSET, THEME_UNSET, THEME_UNSET, storm), twilight);
	AssertEq("and is back after it", Test_ThemeAt(until, THEME_UNSET, THEME_UNSET, THEME_UNSET, storm), storm);
	AssertTrue("a weather set by hand counts", Theme_HandWeather(true, false));
	AssertFalse("but waits at New Year", Theme_HandWeather(true, true));
	AssertFalse("and there is none when nobody set one", Theme_HandWeather(false, false));
}

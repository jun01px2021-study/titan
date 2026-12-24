// titan-consumables: the Weather Machine (titantf/titan#1064, #1299, #330). The
// player picks snow, fog, a storm, an ash haze or a theme of the map in a menu (before anything is
// spent) and the server has it for the rest of the map, any time of year:
// titan-seasonal makes the weather (weather.sp there, TitanSeasonal_StartWeather)
// and decides what may be set. The menu offers only what can start now, and the
// pick is checked again when it is made and when it is applied. The players'
// `snow` opt-out hides all of it. One per map; refused (not spent) while New Year
// has Twilight on every server (titantf/titan#1768), when an
// admin set the weather, the map has its own or titan-seasonal is not loaded.
// A theme (themes_item.sp there) is another sky, light and fog; an admin's choice
// comes before it and ends it.
// Off in MvM, Attack on Teufort and Dodgeball (Slots_ModeAllows).

static const char s_sWeatherLooks[][] = { "snow", "fog", "storm", "ash" };
static const char s_sWeatherTitles[][] = { "Snow", "Fog", "Storm (fog and soft lightning)", "Ash haze" };
static const char s_sWeatherChat[][] = { "snow", "fog", "a storm", "an ash haze" };

#define WEATHER_THEME       "theme:" // before the name of a theme in the pick
#define WEATHER_THEME_LEN   6

static bool s_bWeatherUsed; // one per map

void Weather_OnMapStart()
{
	s_bWeatherUsed = false;
}

/** titan-seasonal is loaded and has the weather natives. */
static bool Weather_On()
{
	return GetFeatureStatus(FeatureType_Native, "TitanSeasonal_CanStartWeather") == FeatureStatus_Available
		&& GetFeatureStatus(FeatureType_Native, "TitanSeasonal_StartWeather") == FeatureStatus_Available;
}

/** ... and the natives for the themes of a map. */
static bool Weather_ThemesOn()
{
	return GetFeatureStatus(FeatureType_Native, "TitanSeasonal_ItemTheme") == FeatureStatus_Available
		&& GetFeatureStatus(FeatureType_Native, "TitanSeasonal_CanStartTheme") == FeatureStatus_Available
		&& GetFeatureStatus(FeatureType_Native, "TitanSeasonal_StartTheme") == FeatureStatus_Available;
}

/** New Year is on: the weather and the theme are the same on every server until it ends. */
static bool Weather_NewYear()
{
	return GetFeatureStatus(FeatureType_Native, "TitanSeasonal_NewYearTheme") == FeatureStatus_Available && TitanSeasonal_NewYearTheme();
}

/** ... and so it is in Christmas week. */
static bool Weather_ChristmasWeek()
{
	return GetFeatureStatus(FeatureType_Native, "TitanSeasonal_ChristmasWeek") == FeatureStatus_Available && TitanSeasonal_ChristmasWeek();
}

/** The next theme that can start now, from `index` on; false when there is none left. */
static bool Weather_NextTheme(int &index, char[] name, int nameLen, char[] title, int titleLen)
{
	while (Weather_ThemesOn() && TitanSeasonal_ItemTheme(index++, name, nameLen, title, titleLen))
	{
		if (TitanSeasonal_CanStartTheme(name))
		{
			return true;
		}
	}
	return false;
}

/** The title of the theme in a pick ("theme:night"); false for anything else. */
static bool Weather_ThemeTitle(const char[] pick, char[] title, int titleLen)
{
	char name[16];
	if (StrContains(pick, WEATHER_THEME) != 0 || !Weather_ThemesOn())
	{
		return false;
	}
	for (int i = 0; TitanSeasonal_ItemTheme(i, name, sizeof(name), title, titleLen); i++)
	{
		if (StrEqual(pick[WEATHER_THEME_LEN], name))
		{
			return true;
		}
	}
	return false;
}

/** The pick of the menu can start now. */
static bool Weather_CanStart(const char[] pick)
{
	char title[32];
	if (Weather_ThemeTitle(pick, title, sizeof(title)))
	{
		return TitanSeasonal_CanStartTheme(pick[WEATHER_THEME_LEN]);
	}
	return Weather_Parse(pick) != -1 && Weather_On() && TitanSeasonal_CanStartWeather(pick);
}

/** The index of a look the item may set, or -1. */
static int Weather_Parse(const char[] look)
{
	for (int i = 0; i < sizeof(s_sWeatherLooks); i++)
	{
		if (StrEqual(look, s_sWeatherLooks[i]))
		{
			return i;
		}
	}
	return -1;
}

/** Refusals before the consume: the Weather Machine is not spent. */
bool Weather_CheckUsable(int client)
{
	if (!Weather_On())
	{
		Titan_PrintPlain(client, "\x07FF4040The weather cannot be changed on this server. The item was not consumed.");
		return false;
	}
	if (Weather_ChristmasWeek())
	{
		Titan_PrintPlain(client, "\x07FF4040Christmas week is on, so every server has the Twilight theme until New Year is over. The item was not consumed.");
		return false;
	}
	if (Weather_NewYear())
	{
		Titan_PrintPlain(client, "\x07FF4040New Year is on, so every server has the Twilight theme until it ends. The item was not consumed.");
		return false;
	}
	if (s_bWeatherUsed)
	{
		Titan_PrintPlain(client, "\x07FF4040A Weather Machine already set the weather of this map. The item was not consumed.");
		return false;
	}
	for (int i = 0; i < sizeof(s_sWeatherLooks); i++)
	{
		if (TitanSeasonal_CanStartWeather(s_sWeatherLooks[i]))
		{
			return true;
		}
	}
	char name[16], title[32];
	int theme = 0;
	if (Weather_NextTheme(theme, name, sizeof(name), title, sizeof(title)))
	{
		return true;
	}
	Titan_PrintPlain(client, "\x07FF4040The weather of this map cannot be changed right now. The item was not consumed.");
	return false;
}

/** The pick menu; the consume is sent once a weather is chosen. */
void Weather_Choose(int client, int slot)
{
	Menu menu = new Menu(Weather_MenuHandler);
	Titan_MenuTitle(menu, "Weather Machine: pick the weather\nA theme changes the light, the fog and the sky.\nThe sky picture may only show from the next map.");
	char info[32], name[16], title[32], line[48];
	for (int i = 0; i < sizeof(s_sWeatherLooks); i++)
	{
		if (TitanSeasonal_CanStartWeather(s_sWeatherLooks[i]))
		{
			Format(info, sizeof(info), "%d|%s", slot, s_sWeatherLooks[i]);
			menu.AddItem(info, s_sWeatherTitles[i]);
		}
	}
	int theme = 0;
	while (Weather_NextTheme(theme, name, sizeof(name), title, sizeof(title)))
	{
		Format(info, sizeof(info), "%d|%s%s", slot, WEATHER_THEME, name);
		Format(line, sizeof(line), "Theme: %s", title);
		menu.AddItem(info, line);
	}
	menu.Display(client, 30);
}

public int Weather_MenuHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[32];
		menu.GetItem(param, info, sizeof(info));
		int sep = FindCharInString(info, '|');
		int slot = StringToInt(info);
		if (sep == -1 || !Weather_CanStart(info[sep + 1]))
		{
			Titan_PrintPlain(client, "\x07FF4040That weather can no longer be picked. The item was not consumed.");
		}
		else if (Slots_StillUsable(client, slot, "Item_WeatherMachine"))
		{
			Slots_Emit(client, slot, 0, info[sep + 1]);
		}
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/** Applied consume: the picked weather or theme until the map ends. False = refund. */
bool Weather_Apply(int client, const char[] choice)
{
	char title[32];
	if (Weather_ThemeTitle(choice, title, sizeof(title)))
	{
		return Weather_ApplyTheme(client, choice[WEATHER_THEME_LEN], title);
	}
	int look = Weather_Parse(choice);
	if (look == -1 || s_bWeatherUsed || !Weather_On() || !TitanSeasonal_StartWeather(s_sWeatherLooks[look]))
	{
		return false;
	}
	s_bWeatherUsed = true;
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used a \x0700AA4CWeather Machine\x01: %s for the rest of the map! Type !snow to hide it.", name, s_sWeatherChat[look]);
	LogMessage("Weather Machine: %L set the weather to %s for the rest of the map", client, s_sWeatherLooks[look]);
	return true;
}

static bool Weather_ApplyTheme(int client, const char[] theme, const char[] title)
{
	if (s_bWeatherUsed || !TitanSeasonal_StartTheme(theme))
	{
		return false;
	}
	s_bWeatherUsed = true;
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used a \x0700AA4CWeather Machine\x01: the theme %s for the rest of the map! Type !snow to hide its fog.", name, title);
	LogMessage("Weather Machine: %L gave the map the theme %s for the rest of the map", client, theme);
	return true;
}

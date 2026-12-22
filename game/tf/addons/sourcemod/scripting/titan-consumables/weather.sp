// titan-consumables: the Weather Machine (titantf/titan#1064, #1299). The
// player picks snow, fog, a storm or an ash haze in a menu (before anything is
// spent) and the server has it for the rest of the map, any time of year:
// titan-seasonal makes the weather (weather.sp there, TitanSeasonal_StartWeather)
// and decides what may be set. The menu offers only what can start now, and the
// pick is checked again when it is made and when it is applied. The players'
// `snow` opt-out hides all of it. One per map; refused (not spent) when an
// admin set the weather, the map has its own or titan-seasonal is not loaded.
// Off in MvM, Attack on Teufort and Dodgeball (Slots_ModeAllows).

static const char s_sWeatherLooks[][] = { "snow", "fog", "storm", "ash" };
static const char s_sWeatherTitles[][] = { "Snow", "Fog", "Storm (fog and soft lightning)", "Ash haze" };
static const char s_sWeatherChat[][] = { "snow", "fog", "a storm", "an ash haze" };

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
	Titan_PrintPlain(client, "\x07FF4040The weather of this map cannot be changed right now. The item was not consumed.");
	return false;
}

/** The pick menu; the consume is sent once a weather is chosen. */
void Weather_Choose(int client, int slot)
{
	Menu menu = new Menu(Weather_MenuHandler);
	Titan_MenuTitle(menu, "Weather Machine: pick the weather");
	char info[32];
	for (int i = 0; i < sizeof(s_sWeatherLooks); i++)
	{
		if (TitanSeasonal_CanStartWeather(s_sWeatherLooks[i]))
		{
			Format(info, sizeof(info), "%d|%s", slot, s_sWeatherLooks[i]);
			menu.AddItem(info, s_sWeatherTitles[i]);
		}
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
		if (sep == -1 || Weather_Parse(info[sep + 1]) == -1 || !Weather_On() || !TitanSeasonal_CanStartWeather(info[sep + 1]))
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

/** Applied consume: the picked weather until the map ends. False = refund. */
bool Weather_Apply(int client, const char[] choice)
{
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

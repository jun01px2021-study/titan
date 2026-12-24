// titan-mvm: the waves of a mission in the records menu (#1913): the star times of each one, and one
// wave with its best time.

/** The last wave with star times or a best time. */
int Records_LastWave(int client)
{
	int last = g_Records[client].limits.Length - 1; // row 0 is the mission
	RecordsRow row;
	for (int i = 0; i < g_Records[client].waves.Length; i++)
	{
		g_Records[client].waves.GetArray(i, row);
		if (row.wave > last)
		{
			last = row.wave;
		}
	}
	return last > 0 ? last : 0;
}

/** The star times of a wave. False when the website has none. */
static bool Records_WaveLimits(int client, int wave, int times[RATING_TIMES])
{
	if (wave >= g_Records[client].limits.Length)
	{
		return false;
	}
	g_Records[client].limits.GetArray(wave, times);
	return times[0] > 0;
}

/** The best time of a wave. False when there is none. */
static bool Records_WaveBest(int client, int wave, RecordsRow row)
{
	for (int i = 0; i < g_Records[client].waves.Length; i++)
	{
		g_Records[client].waves.GetArray(i, row);
		if (row.wave == wave)
		{
			return true;
		}
	}
	return false;
}

void Records_ShowWaves(int client)
{
	if (g_Records[client].waves == null)
	{
		return;
	}
	int times[RATING_TIMES];
	char text[RECORDS_ROW], info[12], time[RECORDS_TIME];
	RecordsRow best;
	Menu menu = new Menu(Menu_RecordsWaves);
	Records_Short(g_Records[client].name, " -> Waves", text, sizeof(text));
	Titan_MenuTitle(menu, FIT_NAME ... " -> Waves\n%s", text,
		g_Records[client].hasTimes ? "Times for 5, 4, 3 and 2 stars" : "The best times");
	menu.ExitBackButton = true;
	int last = Records_LastWave(client);
	for (int wave = 1; wave <= last; wave++)
	{
		if (Records_WaveLimits(client, wave, times))
		{
			Records_WaveTimes(wave, times, text, sizeof(text));
		}
		else if (Records_WaveBest(client, wave, best))
		{
			Records_TimeText(best.time, best.stars, time, sizeof(time));
			FormatEx(text, sizeof(text), "Wave %d: %s", wave, time);
		}
		else
		{
			continue;
		}
		IntToString(wave, info, sizeof(info));
		menu.AddItem(info, text);
	}
	if (menu.ItemCount == 0)
	{
		menu.AddItem("", "No times yet", ITEMDRAW_DISABLED); // a menu without items is not shown
	}
	Records_Display(menu, client, g_Records[client].firstWaves);
}

public int Menu_RecordsWaves(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_Select)
	{
		char info[12];
		menu.GetItem(item, info, sizeof(info));
		g_Records[client].firstWaves = menu.Selection;
		Records_ShowWave(client, StringToInt(info));
		return 0;
	}
	return Records_OnSubMenu(menu, action, client, item);
}

/** One wave: who was the fastest, and the time each star needs. */
static void Records_ShowWave(int client, int wave)
{
	if (g_Records[client].waves == null)
	{
		return;
	}
	int times[RATING_TIMES];
	char text[RECORDS_ROW], choice[48], time[RECORDS_TIME], drawn[RATING_STARS_LEN];
	Records_ChoiceText(client, g_Records[client].team, choice, sizeof(choice));
	Menu menu = new Menu(Menu_RecordsWave);
	Records_Short(g_Records[client].name, " -> Wave 00", text, sizeof(text));
	Titan_MenuTitle(menu, FIT_NAME ... " -> Wave %d\n%s", text, wave, choice);
	menu.ExitBackButton = true;
	RecordsRow best;
	if (Records_WaveBest(client, wave, best))
	{
		Records_TimeText(best.time, best.stars, time, sizeof(time));
		FormatEx(text, sizeof(text), "Best: %s", time);
		menu.AddItem("", text, ITEMDRAW_DISABLED);
		char row[RECORDS_ROW + 4];
		FormatEx(row, sizeof(row), "by %s", best.who);
		TitanMenu_Fit(text, sizeof(text), row);
		menu.AddItem("", text, ITEMDRAW_DISABLED);
	}
	else
	{
		menu.AddItem("", "No best time yet", ITEMDRAW_DISABLED);
	}
	if (Records_WaveLimits(client, wave, times))
	{
		for (int i = 0; i < RATING_TIMES; i++)
		{
			Times_Clock(times[i], time, sizeof(time));
			Rating_StarText(5 - i, drawn, sizeof(drawn));
			FormatEx(text, sizeof(text), "%s in %s or less", drawn, time);
			menu.AddItem("", text, ITEMDRAW_DISABLED);
		}
	}
	Records_Display(menu, client);
}

public int Menu_RecordsWave(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		Records_ShowWaves(client);
	}
	return 0;
}

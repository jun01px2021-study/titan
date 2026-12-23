// titan-players: the time played board (#161). `!toptime` and its aliases open
// a period menu (this week, all time); each period is a paged panel of 6 rows
// from GET /leaderboards/playtime?period=week|all&page&size=6, the same
// Back / previous / next keys as the XP leaderboards in rank.sp. Picking a
// row opens that player's profile (board_profile.sp, #254).

#define TOPTIME_PAGE_SIZE 6

static float g_fTopTimeLast[MAXPLAYERS + 1];
static int g_iTopTimePage[MAXPLAYERS + 1];
static bool g_bTopTimeWeek[MAXPLAYERS + 1];

void TopTime_Init()
{
	RegConsoleCmd("sm_toptime", Command_TopTime, "Show the players with the most time played");
	RegConsoleCmd("sm_toptimes", Command_TopTime, "Show the players with the most time played");
	RegConsoleCmd("sm_topplaytime", Command_TopTime, "Show the players with the most time played");
	RegConsoleCmd("sm_mostactive", Command_TopTime, "Show the players with the most time played");
}

void TopTime_OnDisconnect(int client)
{
	g_fTopTimeLast[client] = 0.0;
	g_iTopTimePage[client] = 0;
	g_bTopTimeWeek[client] = false;
}

static bool TopTime_Cooldown(int client)
{
	float since = GetEngineTime() - g_fTopTimeLast[client];
	if (g_fTopTimeLast[client] > 0.0 && since < FUN_COMMAND_COOLDOWN)
	{
		Players_Reply(client, "You can only do this again in %.1f seconds.", FUN_COMMAND_COOLDOWN - since);
		return true;
	}
	g_fTopTimeLast[client] = GetEngineTime();
	return false;
}

public Action Command_TopTime(int client, int args)
{
	if (Players_IsHuman(client) && !TopTime_Cooldown(client))
	{
		TopTime_ShowPeriods(client);
	}
	return Plugin_Handled;
}

static void TopTime_ShowPeriods(int client)
{
	Menu menu = new Menu(Menu_TopTimePeriod);
	Titan_MenuTitle(menu, "Time Played\n \n");
	menu.AddItem("week", "This week");
	menu.AddItem("all", "All time");
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_TopTimePeriod(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			char period[8];
			menu.GetItem(item, period, sizeof(period));
			g_bTopTimeWeek[client] = StrEqual(period, "week");
			g_iTopTimePage[client] = 0;
			TopTime_Fetch(client);
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

/** The time played page the player was on (Back from a profile). */
void TopTime_Reopen(int client)
{
	TopTime_Fetch(client);
}

static void TopTime_Retry(int client, any data)
{
	TopTime_Fetch(client);
}

static void TopTime_Fetch(int client)
{
	if (!g_bApi)
	{
		Players_Reply(client, "Service temporarily unavailable.");
		return;
	}
	StringMap query = new StringMap();
	char page[8], size[8];
	IntToString(g_iTopTimePage[client], page, sizeof(page));
	IntToString(TOPTIME_PAGE_SIZE, size, sizeof(size));
	query.SetString("period", g_bTopTimeWeek[client] ? "week" : "all");
	query.SetString("page", page);
	query.SetString("size", size);
	Titan_ShowLoading(client, "Loading the leaderboard");
	Titan_LoadingRetry(client, TopTime_Retry);
	TitanAPI_Get("/leaderboards/playtime", query, OnTopTime, GetClientUserId(client), 60, 0, 60);
	delete query;
}

/** "1,234.5 h" from seconds, one decimal, rounded down (integer math, no float error). */
static void TopTime_Hours(int seconds, char[] out, int maxlen)
{
	int tenths = seconds > 0 ? seconds / 360 : 0;
	char whole[16];
	Titan_FormatNumber(tenths / 10, whole, sizeof(whole));
	Format(out, maxlen, "%s.%d h", whole, tenths % 10);
}

public void OnTopTime(int status, JSON body, const char[] error, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	if (status != 200 || body == null)
	{
		Titan_LoadingFailed(client, "The leaderboard did not load.");
		return;
	}
	JSONObject obj = view_as<JSONObject>(body);
	bool hasMore = obj.GetBool("hasMore");
	JSONArray items = view_as<JSONArray>(obj.Get("items"));
	Panel panel = new Panel();
	Titan_PanelTitle(panel, g_bTopTimeWeek[client] ? "Time Played - This Week\n \n" : "Time Played - All Time\n \n");
	char line[192], name[MAX_NAME_LENGTH], hours[24];
	int count = items == null ? 0 : items.Length;
	if (count > TOPTIME_PAGE_SIZE)
	{
		count = TOPTIME_PAGE_SIZE;
	}
	Board_Begin(client, BOARD_TIME);
	for (int i = 0; i < count; i++)
	{
		JSONObject row = view_as<JSONObject>(items.Get(i));
		Board_SetRow(client, i, row);
		row.GetString("name", name, sizeof(name));
		TitanAPI_SanitizeRemoteText(name, sizeof(name));
		TopTime_Hours(row.GetInt("seconds"), hours, sizeof(hours));
		Format(line, sizeof(line), "#%d %s  %s", row.GetInt("rank"), name, hours);
		panel.DrawItem(line);
		delete row;
	}
	delete items;
	if (count == 0)
	{
		panel.DrawText("No time played yet.\n \n");
	}
	for (int i = count; i < TOPTIME_PAGE_SIZE; i++)
	{
		panel.DrawItem("", ITEMDRAW_NOTEXT);
	}
	panel.DrawItem("[Back]", ITEMDRAW_CONTROL);
	panel.DrawItem("[<]", g_iTopTimePage[client] == 0 ? ITEMDRAW_DISABLED : ITEMDRAW_CONTROL);
	panel.DrawItem("[>]", hasMore ? ITEMDRAW_CONTROL : ITEMDRAW_DISABLED);
	panel.DrawItem("[X]", ITEMDRAW_CONTROL);
	panel.Send(client, Panel_TopTime, MENU_TIME_FOREVER);
	delete panel;
}

public int Panel_TopTime(Menu menu, MenuAction action, int client, int item)
{
	if (action != MenuAction_Select)
	{
		return 0;
	}
	switch (item)
	{
		case 7:
		{
			TopTime_ShowPeriods(client);
		}
		case 8:
		{
			if (g_iTopTimePage[client] > 0)
			{
				g_iTopTimePage[client]--;
				TopTime_Fetch(client);
			}
		}
		case 9:
		{
			g_iTopTimePage[client]++;
			TopTime_Fetch(client);
		}
		case 1, 2, 3, 4, 5, 6:
		{
			if (!Board_Open(client, item))
			{
				TopTime_Fetch(client);
			}
		}
	}
	return 0;
}

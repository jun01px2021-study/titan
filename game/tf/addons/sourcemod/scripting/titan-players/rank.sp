// titan-players: rank, national rank, leaderboards and top nations (legacy
// titan/progression/command.sp, rows 199–206). Reads: GET /players/:id/rank,
// GET /leaderboards/players?country&page&size=6, GET /leaderboards/nations.
// `sm_boost(s)` (same legacy file) belongs to titan-economy. Picking a
// leaderboard row opens that player's profile (board_profile.sp, #254).

static float g_fLastFunCommand[MAXPLAYERS + 1];
static int g_iPage[MAXPLAYERS + 1];
static char g_sCountry[MAXPLAYERS + 1][64];

void Rank_Init()
{
	RegConsoleCmd("sm_pos", Command_Rank, "Show your rank");
	RegConsoleCmd("sm_position", Command_Rank, "Show your rank");
	RegConsoleCmd("sm_rank", Command_Rank, "Show your rank");
	RegConsoleCmd("sm_place", Command_Rank, "Show your rank");
	RegConsoleCmd("sm_xp", Command_Rank, "Show your rank");
	RegConsoleCmd("sm_exp", Command_Rank, "Show your rank");
	RegConsoleCmd("sm_level", Command_Rank, "Show your rank");
	RegConsoleCmd("sm_nr", Command_NationalRank, "Show your national rank");
	RegConsoleCmd("sm_nrank", Command_NationalRank, "Show your national rank");
	static const char boards[][] =
	{
		"sm_lb", "sm_leaderboard", "sm_leaderboards", "sm_top", "sm_top3", "sm_top5", "sm_top10", "sm_top25",
		"sm_top50", "sm_top100", "sm_top200", "sm_top500"
	};
	for (int i = 0; i < sizeof(boards); i++)
	{
		RegConsoleCmd(boards[i], Command_Leaderboards, "Show the leaderboards");
	}
	static const char nations[][] =
	{
		"sm_ntop", "sm_nation", "sm_nationtop", "sm_national", "sm_nationaltop", "sm_topn", "sm_topnation", "sm_topnations"
	};
	// No sm_nt: the titan-items Name Tag shortcut owns it.
	for (int i = 0; i < sizeof(nations); i++)
	{
		RegConsoleCmd(nations[i], Command_TopNations, "Show the top nations");
	}
}

void Rank_OnDisconnect(int client)
{
	g_fLastFunCommand[client] = 0.0;
	g_iPage[client] = 0;
	g_sCountry[client][0] = '\0';
}

static bool Rank_Cooldown(int client)
{
	float since = GetEngineTime() - g_fLastFunCommand[client];
	if (g_fLastFunCommand[client] > 0.0 && since < FUN_COMMAND_COOLDOWN)
	{
		Players_Reply(client, "You can only do this again in %.1f seconds.", FUN_COMMAND_COOLDOWN - since);
		return true;
	}
	g_fLastFunCommand[client] = GetEngineTime();
	return false;
}

static bool Rank_Request(int client, bool national)
{
	char steamId[24], path[96];
	if (!g_bApi || !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		Players_Reply(client, "Service temporarily unavailable.");
		return false;
	}
	Format(path, sizeof(path), "/players/%s/rank", steamId);
	TitanAPI_Get(path, null, national ? OnNationalRank : OnRank, GetClientUserId(client));
	return true;
}

public Action Command_Rank(int client, int args)
{
	if (Players_IsHuman(client) && !Rank_Cooldown(client) && Rank_Request(client, false))
	{
		Players_Reply(client, "Fetching Your Rank..");
	}
	return Plugin_Handled;
}

public Action Command_NationalRank(int client, int args)
{
	if (Players_IsHuman(client) && !Rank_Cooldown(client) && Rank_Request(client, true))
	{
		Players_Reply(client, "Fetching Your National Rank..");
	}
	return Plugin_Handled;
}

public void OnRank(int status, JSON body, const char[] error, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || status != 200 || body == null)
	{
		return;
	}
	JSONObject rank = view_as<JSONObject>(body);
	g_Player[client].rankGlobal = rank.GetInt("global");
	g_Player[client].rankGlobalTotal = rank.GetInt("globalTotal");
	int current, span;
	Profile_LevelXp(client, current, span);
	char bar[512], level[TITAN_LEVEL_TEXT], xp[16], spanText[16], place[16], total[16], score[16];
	Players_ProgressBar(g_Player[client].levelProgress, bar, sizeof(bar));
	TitanLevel_FormatChat(g_Player[client].level, g_Player[client].rebirths, "CCCCCC", level, sizeof(level), _, g_Player[client].season);
	Titan_FormatNumber(current, xp, sizeof(xp));
	Titan_FormatNumber(span, spanText, sizeof(spanText));
	Titan_FormatNumber(g_Player[client].rankGlobal, place, sizeof(place));
	Titan_FormatNumber(g_Player[client].rankGlobalTotal, total, sizeof(total));
	Titan_FormatNumber(g_Player[client].score, score, sizeof(score));
	char name[MAX_NAME_LENGTH * 4];
	TitanChat_StyledName(client, name, sizeof(name), C_GREEN);
	Titan_PrintNamed(0, "\x01%s%s's Level: \x07CCCCCC%s", name, C_WHITE, level);
	PrintToChatAll("\x01%s%s %s %s%s \x07CCCCCC(%s%02.1f%%\x07CCCCCC)", C_WHITE, xp, bar, C_WHITE, spanText, C_WHITE,
		g_Player[client].levelProgress * 100.0);
	Titan_PrintNamed(0, "%s (Progression) %s %sis ranked %s%s/%s %swith a total of %s%s %sXP.", CHAT_TAG, name, C_WHITE,
		C_BLUE, place, total, C_WHITE, C_BLUE, score, C_WHITE);
	PrintToChat(client, "%s Type %s!around%s to see the players ranked around you.", CHAT_TAG, C_BLUE, C_WHITE);
}

public void OnNationalRank(int status, JSON body, const char[] error, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || status != 200 || body == null)
	{
		return;
	}
	JSONObject rank = view_as<JSONObject>(body);
	char country[64], place[16], total[16];
	rank.GetString("country", country, sizeof(country));
	TitanAPI_SanitizeRemoteText(country, sizeof(country));
	Titan_FormatNumber(rank.GetInt("national"), place, sizeof(place));
	Titan_FormatNumber(rank.GetInt("nationalTotal"), total, sizeof(total));
	char name[MAX_NAME_LENGTH * 4];
	TitanChat_StyledName(client, name, sizeof(name), C_GREEN);
	Titan_PrintNamed(0, "%s (Progression) %s %sis ranked %s%s/%s %sin %s.", CHAT_TAG, name, C_WHITE, C_BLUE, place, total,
		C_WHITE, country[0] != '\0' ? country : "Unknown Country");
}

/* ------------------------------- leaderboards ------------------------------ */

public Action Command_Leaderboards(int client, int args)
{
	if (Players_IsHuman(client))
	{
		g_iPage[client] = 0;
		g_sCountry[client][0] = '\0';
		Leaderboards_Fetch(client);
	}
	return Plugin_Handled;
}

/** The leaderboard page the player was on (Back from a profile). */
void Leaderboards_Reopen(int client)
{
	Leaderboards_Fetch(client);
}

static void Leaderboards_Retry(int client, any data)
{
	Leaderboards_Fetch(client);
}

static void Leaderboards_Fetch(int client)
{
	if (!g_bApi)
	{
		Players_Reply(client, "Service temporarily unavailable.");
		return;
	}
	StringMap query = new StringMap();
	char page[8];
	IntToString(g_iPage[client], page, sizeof(page));
	query.SetString("page", page);
	query.SetString("size", "6");
	if (g_sCountry[client][0] != '\0')
	{
		query.SetString("country", g_sCountry[client]);
	}
	Titan_ShowLoading(client, "Loading the leaderboard");
	Titan_LoadingRetry(client, Leaderboards_Retry);
	TitanAPI_Get("/leaderboards/players", query, OnLeaderboards, GetClientUserId(client), 30, 0, 30);
	delete query;
}

public void OnLeaderboards(int status, JSON body, const char[] error, any userid)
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
	char title[128], line[192], name[MAX_NAME_LENGTH], score[24], level[TITAN_LEVEL_TEXT];
	if (g_sCountry[client][0] != '\0')
	{
		Format(title, sizeof(title), "Top Players in %s\n \n", g_sCountry[client]);
	}
	else
	{
		strcopy(title, sizeof(title), "Leaderboards - Overall\n \n");
	}
	Titan_PanelTitle(panel, title);
	Board_Begin(client, BOARD_XP);
	int count = items == null ? 0 : items.Length;
	for (int i = 0; i < count; i++)
	{
		JSONObject row = view_as<JSONObject>(items.Get(i));
		Board_SetRow(client, i, row);
		row.GetString("name", name, sizeof(name));
		TitanAPI_SanitizeRemoteText(name, sizeof(name));
		Titan_FormatNumber(row.GetInt("score"), score, sizeof(score));
		// `rebirths` is absent for a player without one.
		TitanLevel_Format(row.GetInt("level"), row.HasKey("rebirths") ? row.GetInt("rebirths") : 0, level, sizeof(level));
		Format(line, sizeof(line), "[#%d] %s - %s xp (Lvl %s)", row.GetInt("rank"), name, score, level);
		panel.DrawItem(line);
		delete row;
	}
	delete items;
	for (int i = count; i < 6; i++)
	{
		panel.DrawItem("", ITEMDRAW_NOTEXT);
	}
	panel.DrawItem(g_sCountry[client][0] != '\0' ? "[Overall Top Players]" : "[Top Nations]");
	panel.DrawItem("[<]", g_iPage[client] == 0 && g_sCountry[client][0] == '\0' ? ITEMDRAW_DISABLED : ITEMDRAW_CONTROL);
	panel.DrawItem("[>]", hasMore ? ITEMDRAW_CONTROL : ITEMDRAW_DISABLED);
	panel.DrawItem("[X]", ITEMDRAW_CONTROL);
	panel.Send(client, Panel_Leaderboards, MENU_TIME_FOREVER);
	delete panel;
}

public int Panel_Leaderboards(Menu menu, MenuAction action, int client, int item)
{
	if (action != MenuAction_Select)
	{
		return 0;
	}
	switch (item)
	{
		case 7:
		{
			g_iPage[client] = 0;
			if (g_sCountry[client][0] != '\0')
			{
				g_sCountry[client][0] = '\0';
				Leaderboards_Fetch(client);
			}
			else
			{
				Command_TopNations(client, 0);
			}
		}
		case 8:
		{
			if (g_iPage[client] == 0 && g_sCountry[client][0] != '\0')
			{
				g_sCountry[client][0] = '\0';
				Command_TopNations(client, 0);
				return 0;
			}
			g_iPage[client] = g_iPage[client] > 0 ? g_iPage[client] - 1 : 0;
			Leaderboards_Fetch(client);
		}
		case 9:
		{
			g_iPage[client]++;
			Leaderboards_Fetch(client);
		}
		case 1, 2, 3, 4, 5, 6:
		{
			if (!Board_Open(client, item))
			{
				Leaderboards_Fetch(client);
			}
		}
		default:
		{
			g_iPage[client] = 0;
		}
	}
	return 0;
}

static void TopNations_Retry(int client, any data)
{
	Command_TopNations(client, 0);
}

public Action Command_TopNations(int client, int args)
{
	if (!Players_IsHuman(client))
	{
		return Plugin_Handled;
	}
	if (!g_bApi)
	{
		Players_Reply(client, "Service temporarily unavailable.");
		return Plugin_Handled;
	}
	g_fLastFunCommand[client] = GetEngineTime();
	Titan_ShowLoading(client, "Loading the top countries");
	Titan_LoadingRetry(client, TopNations_Retry);
	TitanAPI_Get("/leaderboards/nations", null, OnTopNations, GetClientUserId(client), 300, 0, 300);
	return Plugin_Handled;
}

public void OnTopNations(int status, JSON body, const char[] error, any userid)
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
	JSONArray items = view_as<JSONArray>(view_as<JSONObject>(body).Get("items"));
	Menu menu = new Menu(Menu_TopNations, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "Top Countries - Overall\n \n");
	char name[64], code[8], score[24], line[128];
	int count = items == null ? 0 : items.Length;
	for (int i = 0; i < count; i++)
	{
		JSONObject row = view_as<JSONObject>(items.Get(i));
		row.GetString("name", name, sizeof(name));
		row.GetString("code", code, sizeof(code));
		TitanAPI_SanitizeRemoteText(name, sizeof(name));
		Titan_FormatNumber(row.GetInt("score"), score, sizeof(score));
		Format(line, sizeof(line), "[#%d] %s - %s xp", row.GetInt("rank"), name, score);
		menu.AddItem(code[0] != '\0' ? code : name, line);
		delete row;
	}
	delete items;
	if (count == 0)
	{
		menu.AddItem("", "No countries found.", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_TopNations(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			menu.GetItem(item, g_sCountry[client], sizeof(g_sCountry[]));
			g_iPage[client] = 0;
			Leaderboards_Fetch(client);
		}
		case MenuAction_Cancel:
		{
			if (item == MenuCancel_ExitBack)
			{
				Command_Leaderboards(client, 0);
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

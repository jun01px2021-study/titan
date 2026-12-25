// !battlepass menu (legacy Command_BattlePasses / Client_BattlePass, whose
// SQL menus were never registered): progress of the running campaign and its
// reward track from GET /battlepass/current. The track opens on the page of the
// player's level (titantf/titan#1915).

#define BATTLEPASS_TRACK_CACHE 300

void Menu_Init()
{
	// No sm_bp: titan-items owns it (backpack, like legacy).
	RegConsoleCmd("sm_battlepass", Command_BattlePass, "Show your battle pass.");
	RegConsoleCmd("sm_battlepasses", Command_BattlePass, "Show your battle pass.");
}

public Action Command_BattlePass(int client, int args)
{
	if (QL_IsHuman(client))
	{
		Titan_LoadingUntil(client, Menu_IsLoaded, Menu_OpenLoaded, 0, "Loading your battle pass");
	}
	return Plugin_Handled;
}

static bool Menu_IsLoaded(int client)
{
	return g_bLoaded[client];
}

static void Menu_OpenLoaded(int client, any data)
{
	Menu_ShowBattlePass(client);
}

void Menu_ShowBattlePass(int client)
{
	Menu menu = new Menu(Menu_BattlePassHandler, MenuAction_Select | MenuAction_Cancel | MenuAction_End);
	if (!g_bHasCampaign[client])
	{
		Titan_MenuTitle(menu, "Battle Pass\n \n");
		menu.AddItem("web", "[Web UI: Battle Passes]");
		menu.AddItem("", "No campaign is running.", ITEMDRAW_DISABLED);
	}
	else
	{
		char endsIn[32];
		char xp[16];
		char perLevel[16];
		QL_Remaining(g_iEndsAt[client] - TitanAPI_Now(), endsIn, sizeof(endsIn));
		QL_Number(g_iXp[client], xp, sizeof(xp));
		QL_Number(g_iXpPerLevel[client], perLevel, sizeof(perLevel));
		bool maxed = g_iMaxLevel[client] > 0 && g_iLevel[client] >= g_iMaxLevel[client];
		Titan_MenuTitle(menu, "Battle Pass: " ... FIT_NAME ... "\nEnds in %s\nLevel %d / %d%s, %s / %s XP\nContracts give Battle Pass XP.",
			g_sCampaign[client], endsIn, g_iLevel[client], g_iMaxLevel[client], maxed ? " (MAX)" : "", xp, perLevel);
		menu.AddItem("web", "[Web UI: Battle Pass]");
		menu.AddItem("track", "Reward Track");
	}
	menu.ExitBackButton = CommandExists("sm_today");
	Titan_FitMenu(menu, "battle pass");
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_BattlePassHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char info[16];
		menu.GetItem(item, info, sizeof(info));
		if (StrEqual(info, "web"))
		{
			char url[256];
			g_cvWebUrl.GetString(url, sizeof(url));
			Titan_ShowSite(client, "Battle Pass", url);
		}
		else if (StrEqual(info, "track"))
		{
			Menu_LoadTrack(client, 0);
		}
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		FakeClientCommand(client, "sm_today");
	}
	return 0;
}

static void Menu_LoadTrack(int client, any data)
{
	Titan_ShowLoading(client, "Loading the reward track");
	Titan_LoadingRetry(client, Menu_LoadTrack);
	TitanAPI_Get("/battlepass/current", null, Menu_OnTrack, GetClientUserId(client), BATTLEPASS_TRACK_CACHE, 0, BATTLEPASS_TRACK_CACHE);
}

public void Menu_OnTrack(int status, JSON body, const char[] error, any userId)
{
	int client = GetClientOfUserId(userId);
	if (client <= 0 || !IsClientInGame(client) || !Titan_HideLoading(client))
	{
		return;
	}
	if (status == 404)
	{
		Titan_PrintToChat(client, "No campaign is running.");
		return;
	}
	if (status != 200 || body == null)
	{
		Titan_LoadingFailed(client, "The reward track did not load.");
		return;
	}
	JSONObject track = view_as<JSONObject>(body);
	JSONArray levels = view_as<JSONArray>(track.Get("levels"));
	if (levels == null)
	{
		Titan_LoadingFailed(client, "The reward track did not load.");
		return;
	}
	Menu menu = new Menu(Menu_TrackHandler, MenuAction_Select | MenuAction_Cancel | MenuAction_End);
	Titan_MenuTitle(menu, "Battle Pass: " ... FIT_NAME ... "\nRewards by level (yours: %d)\n \n", g_sCampaign[client], g_iLevel[client]);
	char name[96];
	char quality[32];
	char text[192];
	char row[128];
	int reached = -1; // the row of the player's level, else of the next one with a reward
	for (int i = 0; i < levels.Length; i++)
	{
		JSONObject level = view_as<JSONObject>(levels.Get(i));
		if (level == null)
		{
			continue;
		}
		int number = level.GetInt("level");
		JSONArray items = view_as<JSONArray>(level.Get("items"));
		for (int j = 0; items != null && j < items.Length; j++)
		{
			JSONObject entry = view_as<JSONObject>(items.Get(j));
			if (entry == null)
			{
				continue;
			}
			entry.GetString("name", name, sizeof(name));
			entry.GetString("quality", quality, sizeof(quality));
			TitanAPI_SanitizeRemoteText(name, sizeof(name));
			TitanAPI_SanitizeRemoteText(quality, sizeof(quality));
			FormatEx(text, sizeof(text), "%s%d: %s (%s)", number <= g_iLevel[client] ? "✔ " : "", number, name, quality);
			TitanMenu_Fit(row, sizeof(row), text);
			if (reached < 0 && number >= g_iLevel[client])
			{
				reached = menu.ItemCount;
			}
			menu.AddItem("", row, ITEMDRAW_DISABLED);
			delete entry;
		}
		delete items;
		delete level;
	}
	delete levels;
	if (menu.ItemCount == 0)
	{
		menu.AddItem("", "No rewards on this track.", ITEMDRAW_DISABLED);
	}
	if (reached < 0)
	{
		reached = menu.ItemCount - 1; // past the last reward: its page
	}
	menu.ExitBackButton = true;
	Titan_FitMenu(menu, "battle pass rewards");
	menu.DisplayAt(client, reached / TITAN_MENU_PAGE_ITEMS * TITAN_MENU_PAGE_ITEMS, MENU_TIME_FOREVER);
}

public int Menu_TrackHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		Menu_ShowBattlePass(client);
	}
	return 0;
}

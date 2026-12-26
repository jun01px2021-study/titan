// titan-items: the small menus that ask one thing (#2029): which loadout preset,
// what to search for, and whether an item may really be deleted.

/** The player's next chat line is their search. */
static bool s_SearchWaits[MAXPLAYERS + 1];
#define SEARCH_ASK_SECONDS 30

/** The player's presets, as many as they made and by the names they gave (#2024). */
void Presets_Menu(int client)
{
	char path[96];
	if (!Items_PlayerPath(client, "/loadout/presets", path, sizeof(path)))
	{
		Items_Unavailable(client);
		return;
	}
	Items_Loading(client);
	Titan_LoadingRetry(client, Presets_Retry);
	TitanAPI_Get(path, null, Presets_OnList, Items_RequestData(client));
}

static void Presets_Retry(int client, any data)
{
	Presets_Menu(client);
}

public void Presets_OnList(int status, JSON body, const char[] error, any data)
{
	int client = Items_RequestClient(data);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	JSONObject list = view_as<JSONObject>(body);
	JSONArray presets;
	if (status == 200 && list != null && list.HasKey("presets"))
	{
		presets = view_as<JSONArray>(list.Get("presets"));
	}
	if (presets == null)
	{
		Titan_LoadingFailed(client, "Your presets could not be read.");
		return;
	}
	Presets_Show(client, presets, list.GetInt("active"));
	delete presets;
}

/** A pick loads that preset and opens the loadout, Back changes nothing. */
static void Presets_Show(int client, JSONArray presets, int active)
{
	Menu menu = new Menu(Presets_MenuHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "Loadout preset");
	char info[12], name[TITAN_PRESET_NAME_LEN], row[TITAN_PRESET_NAME_LEN + 16];
	int at = 0;
	for (int i = 0; i < presets.Length; i++)
	{
		JSONObject preset = view_as<JSONObject>(presets.Get(i));
		int id = preset.GetInt("id");
		preset.GetString("name", name, sizeof(name));
		delete preset;
		bool now = id == active;
		if (now)
		{
			at = i;
		}
		IntToString(id, info, sizeof(info));
		// A letter alone says little in a list: "Preset B".
		FormatEx(row, sizeof(row), "%s%s%s", strlen(name) == 1 ? "Preset " : "", name, now ? " (now)" : "");
		menu.AddItem(info, row, now ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	}
	menu.ExitBackButton = true;
	Titan_FitMenu(menu, "loadout presets");
	menu.DisplayAt(client, at / BACKPACK_ROWS_ON_SCREEN * BACKPACK_ROWS_ON_SCREEN, MENU_TIME_FOREVER);
}

public int Presets_MenuHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack && Items_IsHuman(client))
	{
		Loadout_Menu(client);
	}
	else if (action == MenuAction_Select && Items_IsHuman(client))
	{
		char info[12];
		menu.GetItem(item, info, sizeof(info));
		Items_Loading(client);
		if (Actions_SetPreset(client, StringToInt(info)))
		{
			g_Menu[client].awaitLoadout = true;
		}
	}
	return 0;
}

/** Take the player's next chat line as the search of their backpack. */
void Search_Ask(int client)
{
	if (!LibraryExists("titan-chat")
		|| !TitanChat_CaptureInput(client, Search_OnTyped, GetClientUserId(client), float(SEARCH_ASK_SECONDS)))
	{
		Backpack_Open(client, View_All, "");
		PrintToChat(client, "%s Type %s/si <item name>%s to search for an item in your inventory.", CHAT_TAG, C_BLUE, C_WHITE);
		return;
	}
	Menu menu = new Menu(Search_MenuHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "Search your backpack\nType the name of an item in chat.");
	menu.AddItem("cancel", "Cancel");
	menu.ExitBackButton = true;
	Titan_FitMenu(menu, "backpack search");
	s_SearchWaits[client] = menu.Display(client, SEARCH_ASK_SECONDS);
	if (!s_SearchWaits[client])
	{
		TitanChat_CancelCapture(client);
	}
}

/** Stop waiting for the line: the next one is chat again. */
static void Search_Stop(int client)
{
	if (s_SearchWaits[client])
	{
		s_SearchWaits[client] = false;
		TitanChat_CancelCapture(client);
	}
}

public int Search_MenuHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select || (action == MenuAction_Cancel && item == MenuCancel_ExitBack))
	{
		Search_Stop(client);
		if (Items_IsHuman(client))
		{
			Backpack_Open(client, View_All, "");
		}
	}
	// Closed, or another menu opened. At the timeout titan-chat stops by itself.
	else if (action == MenuAction_Cancel && item != MenuCancel_Timeout)
	{
		Search_Stop(client);
	}
	return 0;
}

public void Search_OnTyped(int client, const char[] text, any data)
{
	if (client < 1 || client > MaxClients || !s_SearchWaits[client])
	{
		return;
	}
	s_SearchWaits[client] = false;
	if (!Items_IsHuman(client) || GetClientUserId(client) != data)
	{
		return;
	}
	char line[BACKPACK_FIND_LEN];
	strcopy(line, sizeof(line), text);
	TrimString(line);
	if (line[0] == '\0')
	{
		PrintToChat(client, "%s Nothing was typed, so the search stopped.", CHAT_TAG);
		return;
	}
	if (line[0] == '!' || line[0] == '/')
	{
		CancelClientMenu(client);
		PrintToChat(client, "%s That is a command, so the search stopped. Type it again to use it.", CHAT_TAG);
		return;
	}
	Backpack_LeaveLoadout(client);
	Backpack_Open(client, View_Search, line, 1, true);
}

/** Deleting can't be undone: the row carries the item, so an item selected since is never the one deleted. */
void Delete_Ask(int client)
{
	char name[ITEM_NAME_LEN + 32];
	Items_Label(g_Selected[client].quality, g_Selected[client].name, name, sizeof(name));
	Menu menu = new Menu(Delete_MenuHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "Delete %s" ... FIT_NAME ... " for good?\nIt can't be undone.", g_Selected[client].count > 1 ? "one " : "", name);
	menu.AddItem("", "No, keep it");
	menu.AddItem(g_Selected[client].inventoryId, "Yes, delete it");
	menu.ExitBackButton = true;
	Titan_FitMenu(menu, "delete an item");
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Delete_MenuHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack && Items_IsHuman(client))
	{
		Inspect_Panel(client);
	}
	else if (action == MenuAction_Select && Items_IsHuman(client))
	{
		char inventoryId[ITEM_ID_LEN];
		menu.GetItem(item, inventoryId, sizeof(inventoryId));
		if (inventoryId[0] == '\0')
		{
			Inspect_Panel(client);
		}
		else if (!StrEqual(inventoryId, g_Selected[client].inventoryId))
		{
			PrintToChat(client, "%s That item is no longer selected: open it again to delete it.", CHAT_TAG);
		}
		else if (g_Selected[client].favourite)
		{
			PrintToChat(client, "%s You cannot delete favourited items.", CHAT_TAG);
			Inspect_Panel(client);
		}
		else
		{
			Items_Loading(client);
			Actions_Delete(client);
		}
	}
	return 0;
}

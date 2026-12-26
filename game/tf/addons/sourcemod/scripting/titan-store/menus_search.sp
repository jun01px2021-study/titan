// titan-store: the shop's text search (!ss <name>, !buy <name>, !shop <name>, or
// "Search" in the shop and then the name in chat, #2029): one hit opens the item,
// several hits a list with only those.

/** The player's next chat line is their search. */
static bool s_bSearchWaits[MAXPLAYERS + 1];
#define SEARCH_ASK_SECONDS 30

/** The text after a command, without quotes and outer spaces; false when there is none. */
bool Menus_TypedText(int args, char[] typed, int maxlen)
{
	typed[0] = '\0';
	if (args < 1)
	{
		return false;
	}
	GetCmdArgString(typed, maxlen);
	StripQuotes(typed);
	TrimString(typed);
	return typed[0] != '\0';
}

public Action Command_SearchShop(int client, int args)
{
	if (!Store_IsHuman(client))
	{
		return Plugin_Handled;
	}
	char typed[STORE_SEARCH_LEN];
	if (!Menus_TypedText(args, typed, sizeof(typed)))
	{
		Menus_ShowMain(client);
		Titan_PrintToChat(client, "%t", "Shop search empty", "\x074BDEFF", "\x07FFFFFF");
		return Plugin_Handled;
	}
	Menus_Search(client, typed);
	return Plugin_Handled;
}

/** Search the shop for what the player typed. */
void Menus_Search(int client, const char[] typed)
{
	strcopy(g_sSearch[client], sizeof(g_sSearch[]), typed);
	g_iPage[client] = 0;
	if (!Menus_CatalogReady(client))
	{
		Menus_ShowCategory(client, "Search"); // loads the shop first, then lists the hits
		return;
	}
	float started = GetEngineTime();
	ArrayList hits = Menus_SearchHits(typed);
	if (hits.Length > 1)
	{
		Menus_ShowCategory(client, "Search", hits);
		return;
	}
	g_sCategory[client][0] = '\0'; // Back from the item: the main menu
	if (hits.Length == 1)
	{
		CatalogItem item;
		Catalog_GetAt(hits.Get(0), item);
		Inspect_Show(client, item.id);
	}
	else
	{
		Titan_PrintToChat(client, "%t", "Shop search none", typed);
		Menus_ShowMain(client);
	}
	delete hits;
	TitanPerf_Log("shop", "cache", started);
}

/** The items (catalog indexes) that fit `typed`, a new list; "emotes" finds "Emote" too. */
ArrayList Menus_SearchHits(const char[] typed)
{
	ArrayList hits = Menus_SearchNames(typed);
	char single[STORE_SEARCH_LEN];
	strcopy(single, sizeof(single), typed);
	if (hits.Length == 0 && TitanSearch_Singular(single))
	{
		delete hits;
		hits = Menus_SearchNames(single);
	}
	return hits;
}

/** Items with a word of their "quality name" or type that starts like `typed` first, then the other hits. */
static ArrayList Menus_SearchNames(const char[] typed)
{
	ArrayList hits = new ArrayList();
	ArrayList inside = new ArrayList();
	CatalogItem item;
	char display[160], text[224];
	for (int i = 0; i < Catalog_Count(); i++)
	{
		Catalog_GetAt(i, item);
		Store_DisplayName(item.quality, item.name, display, sizeof(display));
		FormatEx(text, sizeof(text), "%s|%s", display, item.type);
		int fit = TitanSearch_Fit(text, typed);
		if (fit == TitanFit_Word)
		{
			hits.Push(i);
		}
		else if (fit == TitanFit_Inside)
		{
			inside.Push(i);
		}
	}
	Menus_SortByName(hits);
	Menus_SortByName(inside);
	for (int i = 0; i < inside.Length; i++)
	{
		hits.Push(inside.Get(i));
	}
	delete inside;
	return hits;
}

/** "Search" in the shop: take the player's next chat line as the search. */
void Menus_SearchAsk(int client)
{
	if (!LibraryExists("titan-chat")
		|| !TitanChat_CaptureInput(client, Menus_OnSearchTyped, GetClientUserId(client), float(SEARCH_ASK_SECONDS)))
	{
		Menus_ShowMain(client);
		Titan_PrintToChat(client, "%t", "Shop search help", "\x074BDEFF", "\x07FFFFFF");
		return;
	}
	Menu menu = new Menu(Menus_SearchAskHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "%T\n%T", "Shop search title", client, "Shop search ask", client);
	Store_AddItem(menu, client, "cancel", "Shop search cancel");
	menu.ExitBackButton = true;
	Titan_FitMenu(menu, "shop search");
	s_bSearchWaits[client] = menu.Display(client, SEARCH_ASK_SECONDS);
	if (!s_bSearchWaits[client])
	{
		TitanChat_CancelCapture(client);
	}
}

/** Stop waiting for the line: the next one is chat again. */
static void Menus_SearchStop(int client)
{
	if (s_bSearchWaits[client])
	{
		s_bSearchWaits[client] = false;
		TitanChat_CancelCapture(client);
	}
}

public int Menus_SearchAskHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select || (action == MenuAction_Cancel && param == MenuCancel_ExitBack))
	{
		Menus_SearchStop(client);
		if (Store_IsHuman(client))
		{
			Menus_ShowMain(client);
		}
	}
	// Closed, or another menu opened. At the timeout titan-chat stops by itself.
	else if (action == MenuAction_Cancel && param != MenuCancel_Timeout)
	{
		Menus_SearchStop(client);
	}
	return 0;
}

public void Menus_OnSearchTyped(int client, const char[] text, any data)
{
	if (client < 1 || client > MaxClients || !s_bSearchWaits[client])
	{
		return;
	}
	s_bSearchWaits[client] = false;
	if (!Store_IsHuman(client) || GetClientUserId(client) != data)
	{
		return;
	}
	char line[STORE_SEARCH_LEN];
	strcopy(line, sizeof(line), text);
	TrimString(line);
	if (line[0] == '\0')
	{
		Titan_PrintToChat(client, "%t", "Shop search nothing");
		return;
	}
	if (line[0] == '!' || line[0] == '/')
	{
		CancelClientMenu(client);
		Titan_PrintToChat(client, "%t", "Shop search command");
		return;
	}
	Menus_Search(client, line);
}

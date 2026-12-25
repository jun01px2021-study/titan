// titan-challenges: the in-game browser of challenge cards (#111),
// !challenges -> Challenge cards: create, my challenges, trending, top rated,
// completed and search. The lists come from GET /players/:id/challenge-cards
// (at most 50 cards a list); a list and a card's page are drawn from memory.
// Search and the steps of a new card take the next chat line (cards_create.sp).

#define CARDS_PATH "Contracts -> Challenge cards"

/** One card of the list a player looks at. */
enum struct CardItem
{
	char id[32];
	char name[CARD_NAME_BYTES];
	char label[64];        // the objective, "Headshot damage"
	char author[CARD_NAME_BYTES];
	char status[12];       // none, active, stopped, completed
	int goal;
	int progress;
	int plays;
	int completions;
	int ratings;
	int ratingTenths;      // average stars times 10
	int stars;             // the player's own rating, 0 = none
	bool mine;             // the player made it and can delete it
}

ArrayList g_hCardList[MAXPLAYERS + 1];
char g_sCardTab[MAXPLAYERS + 1][12];
char g_sCardSearch[MAXPLAYERS + 1][128];
char g_sCardOpen[MAXPLAYERS + 1][32];
int g_iCardFirst[MAXPLAYERS + 1];

/** The open card is gone: the next reload shows the list. */
void CardsMenu_ForgetCard(int client)
{
	g_sCardOpen[client][0] = '\0';
}

void CardsMenu_ResetClient(int client)
{
	delete g_hCardList[client];
	g_sCardTab[client][0] = '\0';
	g_sCardSearch[client][0] = '\0';
	g_sCardOpen[client][0] = '\0';
	g_iCardFirst[client] = 0;
	g_iCardAsk[client] = 0;
	CardsCreate_ResetClient(client);
}

void CardsMenu_Main(int client)
{
	Menu menu = new Menu(CardsMenu_MainHandler);
	TitanMenu_SetTitle(menu, CARDS_PATH, "Made by players, without rewards");
	menu.AddItem("create", "Create a card");
	menu.AddItem("mine", "My challenges");
	menu.AddItem("trending", "Trending");
	menu.AddItem("top", "Top rated");
	menu.AddItem("completed", "Completed");
	menu.AddItem("search", "Search");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int CardsMenu_MainHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char item[12];
		menu.GetItem(param, item, sizeof(item));
		if (StrEqual(item, "create"))
		{
			CardsCreate_Begin(client);
		}
		else if (StrEqual(item, "search"))
		{
			CardsPrompt_Ask(client, CardPrompt_Search);
		}
		else
		{
			CardsMenu_Open(client, item);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Menus_Main(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/* ---------------------------------- lists ---------------------------------- */

/** Open list `tab` (CARD_GAME_TABS in packages/game-contract); `search` is for the tab "search". */
void CardsMenu_Open(int client, const char[] tab, const char[] search = "")
{
	strcopy(g_sCardTab[client], sizeof(g_sCardTab[]), tab);
	strcopy(g_sCardSearch[client], sizeof(g_sCardSearch[]), search);
	g_sCardOpen[client][0] = '\0';
	g_iCardFirst[client] = 0;
	CardsMenu_Fetch(client);
}

/** The same, when the player has not opened another menu since. */
void CardsMenu_OpenIfFree(int client, const char[] tab)
{
	if (GetClientMenu(client) == MenuSource_None)
	{
		CardsMenu_Open(client, tab);
	}
}

/** Something about the open card changed: read the list again and show the card. */
void CardsMenu_Reload(int client)
{
	if (g_sCardTab[client][0] != '\0' && GetClientMenu(client) == MenuSource_None)
	{
		CardsMenu_Fetch(client);
	}
}

static void CardsMenu_Fetch(int client)
{
	char steamId[24], path[64];
	if (!g_bApi || !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		Titan_PrintToChat(client, "Challenge cards are not available right now. Please try again.");
		return;
	}
	FormatEx(path, sizeof(path), "/players/%s/challenge-cards", steamId);
	StringMap query = new StringMap();
	query.SetString("tab", g_sCardTab[client]);
	if (g_sCardSearch[client][0] != '\0')
	{
		query.SetString("q", g_sCardSearch[client]);
	}
	TitanAPI_Get(path, query, CardsMenu_OnList, CardsAction_NewAsk(client));
	delete query;
}

public void CardsMenu_OnList(int httpStatus, JSON body, const char[] error, any ask)
{
	int client = CardsAction_Asked(ask);
	if (client == 0)
	{
		return;
	}
	JSONObject root = view_as<JSONObject>(body);
	if (httpStatus != 200 || root == null || !root.HasKey("items"))
	{
		Titan_PrintToChat(client, "Challenge cards are not available right now. Please try again.");
		return;
	}
	delete g_hCardList[client];
	g_hCardList[client] = new ArrayList(sizeof(CardItem));
	JSONArray items = view_as<JSONArray>(root.Get("items"));
	for (int i = 0; i < items.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(items.Get(i));
		CardItem item;
		CardsMenu_ReadItem(row, item);
		delete row;
		g_hCardList[client].PushArray(item, sizeof(item));
	}
	delete items;
	if (GetClientMenu(client) != MenuSource_None)
	{
		return; // the player opened something else while this loaded
	}
	if (g_sCardOpen[client][0] != '\0')
	{
		CardsMenu_Card(client);
		return;
	}
	CardsMenu_List(client);
}

static void CardsMenu_ReadText(JSONObject row, const char[] key, char[] out, int maxlen)
{
	row.GetString(key, out, maxlen);
	TitanAPI_SanitizeRemoteText(out, maxlen);
}

static void CardsMenu_ReadItem(JSONObject row, CardItem item)
{
	row.GetString("id", item.id, sizeof(item.id));
	row.GetString("status", item.status, sizeof(item.status));
	CardsMenu_ReadText(row, "name", item.name, sizeof(item.name));
	CardsMenu_ReadText(row, "label", item.label, sizeof(item.label));
	CardsMenu_ReadText(row, "author", item.author, sizeof(item.author));
	item.goal = row.GetInt("goal");
	item.progress = row.GetInt("progress");
	item.plays = row.GetInt("plays");
	item.completions = row.GetInt("completions");
	item.ratings = row.GetInt("ratings");
	item.ratingTenths = row.GetInt("ratingTenths");
	item.stars = row.GetInt("stars");
	item.mine = row.GetBool("mine");
}

static void CardsMenu_TabName(const char[] tab, char[] out, int maxlen)
{
	if (StrEqual(tab, "mine"))
	{
		strcopy(out, maxlen, "My challenges");
	}
	else if (StrEqual(tab, "top"))
	{
		strcopy(out, maxlen, "Top rated");
	}
	else if (StrEqual(tab, "completed"))
	{
		strcopy(out, maxlen, "Completed");
	}
	else if (StrEqual(tab, "search"))
	{
		strcopy(out, maxlen, "Search");
	}
	else
	{
		strcopy(out, maxlen, "Trending");
	}
}

/** "Rocket rain ★4.3": one menu line. A card being played starts with ">". */
static void CardsMenu_Line(const CardItem item, char[] out, int maxlen)
{
	char rating[16], name[CARD_NAME_BYTES];
	rating[0] = '\0';
	int width = TITAN_MENU_WIDTH;
	if (item.ratings > 0)
	{
		FormatEx(rating, sizeof(rating), " ★%d.%d", item.ratingTenths / 10, item.ratingTenths % 10);
		width -= 5;
	}
	bool playing = StrEqual(item.status, "active");
	TitanMenu_Fit(name, sizeof(name), item.name, playing ? width - 2 : width);
	FormatEx(out, maxlen, "%s%s%s", playing ? "> " : "", name, rating);
}

static void CardsMenu_List(int client)
{
	char tab[32], path[64], about[128];
	CardsMenu_TabName(g_sCardTab[client], tab, sizeof(tab));
	FormatEx(path, sizeof(path), "Challenge cards -> %s", tab);
	bool search = StrEqual(g_sCardTab[client], "search");
	about[0] = '\0';
	if (search)
	{
		TitanMenu_Fit(about, sizeof(about), g_sCardSearch[client]);
	}
	Menu menu = new Menu(CardsMenu_ListHandler);
	TitanMenu_SetTitle(menu, path, about);
	if (search)
	{
		menu.AddItem("search", "Search again");
	}
	int count = g_hCardList[client] == null ? 0 : g_hCardList[client].Length;
	for (int i = 0; i < count; i++)
	{
		CardItem item;
		char line[CARD_NAME_BYTES + 24];
		g_hCardList[client].GetArray(i, item, sizeof(item));
		CardsMenu_Line(item, line, sizeof(line));
		menu.AddItem(item.id, line);
	}
	if (count == 0)
	{
		menu.AddItem("", search ? "No card matches that." : "No challenge cards here yet.", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	int last = menu.ItemCount - 1; // a deleted card may have emptied the last page
	int first = g_iCardFirst[client] <= last ? g_iCardFirst[client] : last / TITAN_MENU_PAGE_ITEMS * TITAN_MENU_PAGE_ITEMS;
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

public int CardsMenu_ListHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char id[32];
		menu.GetItem(param, id, sizeof(id));
		if (StrEqual(id, "search"))
		{
			CardsPrompt_Ask(client, CardPrompt_Search);
			return 0;
		}
		g_iCardFirst[client] = menu.Selection;
		strcopy(g_sCardOpen[client], sizeof(g_sCardOpen[]), id);
		CardsMenu_Card(client);
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		CardsMenu_Main(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/* -------------------------------- one card --------------------------------- */

/** The card g_sCardOpen of the loaded list. */
static bool CardsMenu_FindOpen(int client, CardItem item)
{
	for (int i = 0; g_hCardList[client] != null && i < g_hCardList[client].Length; i++)
	{
		g_hCardList[client].GetArray(i, item, sizeof(item));
		if (StrEqual(item.id, g_sCardOpen[client]))
		{
			return true;
		}
	}
	return false;
}

/** The text over the options: name, objective and goal, then what players did with it, then the player's own part. */
static void CardsMenu_About(int client, const CardItem item, char[] out, int maxlen)
{
	char goal[16], author[CARD_NAME_BYTES], label[64], part[256];
	Titan_WrapText(item.name, out, maxlen, TITAN_MENU_WIDTH);
	Objective_Number(item.goal, goal, sizeof(goal));
	TitanMenu_Fit(author, sizeof(author), item.author, 20);
	TitanMenu_Fit(label, sizeof(label), item.label);
	FormatEx(part, sizeof(part), "\n \n%s\nGoal: %s\nBy %s\n \nStarted by %d, finished by %d", label, goal, author, item.plays, item.completions);
	StrCat(out, maxlen, part);
	if (item.ratings > 0)
	{
		FormatEx(part, sizeof(part), "\nRated %d.%d of 5 (%d)", item.ratingTenths / 10, item.ratingTenths % 10, item.ratings);
		StrCat(out, maxlen, part);
	}
	if (StrEqual(item.status, "none"))
	{
		return;
	}
	CardSlot slot;
	bool playing = Cards_Find(client, item.id, slot) != -1;
	char progress[16];
	Objective_Number(playing ? Cards_Current(client, slot) : item.progress, progress, sizeof(progress));
	FormatEx(part, sizeof(part), "\n \nYour progress: %s/%s%s", progress, goal,
		playing && !slot.local ? "\nDoes not count on this map" : "");
	StrCat(out, maxlen, part);
}

static void CardsMenu_Card(int client)
{
	CardItem item;
	if (!CardsMenu_FindOpen(client, item))
	{
		// It left the list (staff removed it, or another search): show what is there.
		g_sCardOpen[client][0] = '\0';
		CardsMenu_List(client);
		return;
	}
	char about[384], line[64];
	CardsMenu_About(client, item, about, sizeof(about));
	Menu menu = new Menu(CardsMenu_CardHandler);
	TitanMenu_SetTitle(menu, "Challenge cards -> Card", about);
	if (StrEqual(item.status, "active"))
	{
		menu.AddItem("stop", "Stop playing");
	}
	else if (StrEqual(item.status, "completed"))
	{
		menu.AddItem("", "Completed", ITEMDRAW_DISABLED);
	}
	else
	{
		menu.AddItem("start", StrEqual(item.status, "stopped") ? "Go on with this card" : "Play this card");
	}
	if (item.mine)
	{
		menu.AddItem("delete", "Delete this card");
	}
	else if (item.stars > 0)
	{
		FormatEx(line, sizeof(line), "Change your rating (★%d)", item.stars);
		menu.AddItem("rate", line);
	}
	else if (!StrEqual(item.status, "none"))
	{
		menu.AddItem("rate", "Rate this card");
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int CardsMenu_CardHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char item[12];
		menu.GetItem(param, item, sizeof(item));
		if (StrEqual(item, "start"))
		{
			CardsAction_Start(client, g_sCardOpen[client]);
		}
		else if (StrEqual(item, "stop"))
		{
			CardsAction_Stop(client, g_sCardOpen[client]);
		}
		else if (StrEqual(item, "rate"))
		{
			CardsMenu_Rate(client);
		}
		else if (StrEqual(item, "delete"))
		{
			CardsMenu_Delete(client);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		g_sCardOpen[client][0] = '\0';
		CardsMenu_List(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

static void CardsMenu_Rate(int client)
{
	Menu menu = new Menu(CardsMenu_RateHandler);
	TitanMenu_SetTitle(menu, "Challenge cards -> Rate", "How good is this card?");
	menu.AddItem("5", "★★★★★ Great");
	menu.AddItem("4", "★★★★ Good");
	menu.AddItem("3", "★★★ Okay");
	menu.AddItem("2", "★★ Weak");
	menu.AddItem("1", "★ Bad");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int CardsMenu_RateHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char stars[4];
		menu.GetItem(param, stars, sizeof(stars));
		CardsAction_Rate(client, g_sCardOpen[client], StringToInt(stars));
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		CardsMenu_Card(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

static void CardsMenu_Delete(int client)
{
	Menu menu = new Menu(CardsMenu_DeleteHandler);
	TitanMenu_SetTitle(menu, "Challenge cards -> Delete", "Delete this card for good?");
	menu.AddItem("no", "No, keep it");
	menu.AddItem("yes", "Yes, delete it");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int CardsMenu_DeleteHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select && param == 1)
	{
		CardsAction_Delete(client, g_sCardOpen[client]);
	}
	else if (action == MenuAction_Select || (action == MenuAction_Cancel && param == MenuCancel_ExitBack))
	{
		CardsMenu_Card(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

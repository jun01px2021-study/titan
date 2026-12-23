// titan-store: shop menus (legacy titan/item/shop/shop.sp + search.sp):
// main menu, Hot / On Sale / Newest, Browse Shop categories (./categories.sp,
// the website shop's list) and text search, all filtered and sorted from the
// in-memory catalog.

enum StoreSort
{
	Sort_SaleThenPrice = 0,  // ORDER BY sale DESC, item_price ASC
	Sort_SaleThenName,       // ORDER BY sale DESC, item_name ASC
	Sort_SaleThenNewest,     // ORDER BY sale DESC, item_id DESC
	Sort_Sale,               // ORDER BY sale DESC
	Sort_Sold,               // ORDER BY sold DESC
	Sort_Newest,             // ORDER BY item_id DESC
	Sort_Name                // ORDER BY item_name ASC
}

static StoreSort s_SortMode;

// Sorted lists (catalog indexes) per list key, kept until the catalog changes:
// a page is then a copy of a ready list, not a sort of the whole catalog.
static StringMap s_Lists;
static int s_iListsVersion = -1;

/** The order of a category's list (the legacy shop's; new categories: sale, then price). */
static StoreSort Menus_SortOf(const char[] type)
{
	if (StrEqual(type, "Emote"))
	{
		return Sort_SaleThenNewest;
	}
	if (StrEqual(type, "Name Tag") || StrEqual(type, "Chat Dye") || StrEqual(type, "Trail") || StrEqual(type, "REM")
		|| StrEqual(type, "Dispenser Theme") || StrEqual(type, "Spawn Music") || StrEqual(type, "Upgrade Station Music")
		|| StrEqual(type, "Charge Reaction"))
	{
		return Sort_SaleThenName;
	}
	return Sort_SaleThenPrice;
}

void Menus_Init()
{
	Categories_Init();

	RegConsoleCmd("sm_buy", Command_Shop, "Open the item shop");
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	if (StrContains(map, "rp_") == -1)
	{
		// legacy: sm_shop is left to the roleplay mod on rp_ maps
		RegConsoleCmd("sm_shop", Command_Shop, "Open the item shop");
	}
	RegConsoleCmd("sm_ss", Command_SearchShop, "Search the item shop: sm_ss <text>");
	RegConsoleCmd("sm_searchsh", Command_SearchShop, "Search the item shop: sm_ss <text>");
	RegConsoleCmd("sm_searchshop", Command_SearchShop, "Search the item shop: sm_ss <text>");
}

/* ------------------------------- main menu -------------------------------- */

public Action Command_Shop(int client, int args)
{
	if (Store_IsHuman(client))
	{
		float started = GetEngineTime();
		Menus_ShowMain(client);
		TitanPerf_Log("shop", "cache", started);
	}
	return Plugin_Handled;
}

void Menus_ShowMain(int client)
{
	char wallet[32];
	Store_FormatWallet(Store_GetCredits(client), wallet, sizeof(wallet));
	Menu menu = new Menu(Menus_MainHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "Item Shop\nWallet: %s", wallet);
	menu.AddItem("Browse", "Browse");
	menu.AddItem("Sale", "On Sale");
	menu.AddItem("Hot", "Hot");
	menu.AddItem("New", "Newest");
	menu.AddItem("Search", "Search");
	menu.AddItem("Cart", "Cart (website)");
	menu.AddItem("Web", "Shop on titan.tf");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menus_MainHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char key[16];
		menu.GetItem(param, key, sizeof(key));
		g_iPage[client] = 0;
		if (StrEqual(key, "Cart"))
		{
			Web_Open(client, "Shopping Cart", "/cart");
		}
		else if (StrEqual(key, "Web"))
		{
			Web_Open(client, "Shop", "/shop");
		}
		else if (StrEqual(key, "Browse"))
		{
			Menus_ShowBrowse(client);
		}
		else if (StrEqual(key, "Search"))
		{
			Menus_ShowMain(client);
			Titan_PrintToChat(client, "Type \x074BDEFF/ss <item name>\x07FFFFFF to search for an item in the item shop.");
		}
		else
		{
			Menus_ShowCategory(client, key);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		// legacy Command_Store: the store hub belongs to titan-items
		FakeClientCommandEx(client, "sm_store");
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/* ------------------------------ browse menu ------------------------------- */

void Menus_ShowBrowse(int client)
{
	char wallet[32];
	Store_FormatWallet(Store_GetCredits(client), wallet, sizeof(wallet));
	Menu menu = new Menu(Menus_BrowseHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "Shop\nWallet: %s\n \n", wallet);
	ShopCategory cat;
	for (int i = 0; i < Categories_Count(); i++)
	{
		Categories_GetAt(i, cat);
		menu.AddItem(cat.type, cat.label);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menus_BrowseHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char key[CATEGORY_LEN];
		menu.GetItem(param, key, sizeof(key));
		g_iPage[client] = 0;
		Menus_ShowCategory(client, key);
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Menus_ShowMain(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/* ------------------------------ item lists -------------------------------- */

public Action Command_SearchShop(int client, int args)
{
	if (!Store_IsHuman(client))
	{
		return Plugin_Handled;
	}
	if (args < 1)
	{
		Menus_ShowMain(client);
		Titan_PrintToChat(client, "Please add the name of the item you want to search for after the command.");
		return Plugin_Handled;
	}
	GetCmdArgString(g_sSearch[client], sizeof(g_sSearch[]));
	StripQuotes(g_sSearch[client]);
	TrimString(g_sSearch[client]);
	g_iPage[client] = 0;
	Menus_ShowCategory(client, "Search");
	return Plugin_Handled;
}

/** Case-insensitive "quality name" (hex stripped) or type contains `needle`. */
static bool Menus_MatchesSearch(const CatalogItem item, const char[] needle)
{
	char hay[160];
	Store_DisplayName(item.quality, item.name, hay, sizeof(hay));
	return StrContains(hay, needle, false) != -1 || StrContains(item.type, needle, false) != -1;
}

public int Menus_Compare(int index1, int index2, Handle array, Handle hndl)
{
	ArrayList list = view_as<ArrayList>(array);
	CatalogItem a, b;
	Catalog_GetAt(list.Get(index1), a);
	Catalog_GetAt(list.Get(index2), b);
	switch (s_SortMode)
	{
		case Sort_Sold:
		{
			return b.sold - a.sold;
		}
		case Sort_Newest:
		{
			return Menus_CompareNewest(a, b);
		}
		case Sort_Name:
		{
			return strcmp(a.name, b.name, false);
		}
	}
	if (a.sale != b.sale)
	{
		return a.sale > b.sale ? -1 : 1;
	}
	switch (s_SortMode)
	{
		case Sort_SaleThenPrice:
		{
			return a.price - b.price;
		}
		case Sort_SaleThenName:
		{
			return strcmp(a.name, b.name, false);
		}
		case Sort_SaleThenNewest:
		{
			return Menus_CompareNewest(a, b);
		}
	}
	return 0;
}

static int Menus_CompareNewest(const CatalogItem a, const CatalogItem b)
{
	if (a.at != b.at)
	{
		return b.at - a.at;
	}
	return StringToInt(b.id) - StringToInt(a.id);
}

/** The ready sorted list of `key` (owned by s_Lists), or null. */
static ArrayList Menus_CachedList(const char[] key)
{
	if (s_Lists == null)
	{
		s_Lists = new StringMap();
	}
	if (s_iListsVersion != g_iCatalogVersion)
	{
		// Indexes of an older catalog point at other items now.
		StringMapSnapshot snap = s_Lists.Snapshot();
		char name[CATEGORY_LEN];
		ArrayList old;
		for (int i = 0; i < snap.Length; i++)
		{
			snap.GetKey(i, name, sizeof(name));
			if (s_Lists.GetValue(name, old))
			{
				delete old;
			}
		}
		delete snap;
		s_Lists.Clear();
		s_iListsVersion = g_iCatalogVersion;
	}
	ArrayList list = null;
	s_Lists.GetValue(key, list);
	return list;
}

static bool Menus_CatalogReady(int client)
{
	return Catalog_Count() > 0;
}

static void Menus_OpenList(int client, any data)
{
	Menus_Back(client);
}

/** Open a list: "Hot", "Sale", "New", "Search" or a Browse category key. */
void Menus_ShowCategory(int client, const char[] key)
{
	float started = GetEngineTime();
	strcopy(g_sCategory[client], sizeof(g_sCategory[]), key);
	if (!Menus_CatalogReady(client))
	{
		// Only before the very first sync of a plugin start with no local copy: the list opens when it lands.
		Catalog_Sync();
		Titan_LoadingUntil(client, Menus_CatalogReady, Menus_OpenList, 0, "Loading the shop");
		Titan_LoadingRetry(client, Menus_OpenList); // asks for the catalog again
		TitanPerf_Log("shop-page", "api", started);
		return;
	}

	char title[96];
	int limit = 0;
	ShopCategory cat;
	bool category = false;
	if (StrEqual(key, "Hot"))
	{
		strcopy(title, sizeof(title), "Item Shop -> Hot\n \n");
		s_SortMode = Sort_Sold;
		limit = 10;
	}
	else if (StrEqual(key, "Sale"))
	{
		strcopy(title, sizeof(title), "Item Shop -> On Sale\n \n");
		s_SortMode = Sort_Sale;
	}
	else if (StrEqual(key, "New"))
	{
		strcopy(title, sizeof(title), "Item Shop -> Newest Items\n \n");
		s_SortMode = Sort_Newest;
		limit = 100;
	}
	else if (StrEqual(key, "Search"))
	{
		Format(title, sizeof(title), "Item Shop -> \"%s\"\n \n", g_sSearch[client]);
		s_SortMode = Sort_Name;
	}
	else if (Categories_Find(key, cat))
	{
		category = true;
		Format(title, sizeof(title), "Item Shop -> %s\n \n", cat.label);
		s_SortMode = Menus_SortOf(cat.type);
	}
	else
	{
		Titan_PrintToChat(client, "Failed to retrieve items.");
		return;
	}

	// A search is per player; every other list is the same for everyone.
	bool search = StrEqual(key, "Search");
	CatalogItem item;
	ArrayList list = search ? null : Menus_CachedList(key);
	if (list == null)
	{
		list = new ArrayList();
		for (int i = 0; i < Catalog_Count(); i++)
		{
			Catalog_GetAt(i, item);
			bool match;
			if (StrEqual(key, "Sale"))
			{
				match = item.sale > 0.0;
			}
			else if (search)
			{
				match = Menus_MatchesSearch(item, g_sSearch[client]);
			}
			else if (category)
			{
				// As the website shop: the item's type is the category.
				match = StrEqual(item.type, cat.type);
			}
			else
			{
				match = true; // Hot / New: whole catalog
			}
			if (match)
			{
				list.Push(i);
			}
		}
		list.SortCustom(Menus_Compare);
		if (!search)
		{
			s_Lists.SetValue(key, list);
		}
	}

	Menu menu = new Menu(Menus_ListHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "%s", title);
	char line[192], display[160], price[24];
	int count = limit > 0 && list.Length > limit ? limit : list.Length;
	for (int i = 0; i < count; i++)
	{
		Catalog_GetAt(list.Get(i), item);
		Store_DisplayName(item.quality, item.name, display, sizeof(display));
		Titan_FormatCredits(Store_UnitPrice(item), price, sizeof(price));
		if (item.sale > 0.0)
		{
			Format(line, sizeof(line), FIT_NAME ... " [%s] (-%.0f%%)", display, price, item.sale * 100.0);
		}
		else
		{
			Format(line, sizeof(line), FIT_NAME ... " [%s]", display, price);
		}
		menu.AddItem(item.id, line);
	}
	if (search)
	{
		delete list;
	}
	if (menu.ItemCount == 0)
	{
		menu.AddItem("", StrEqual(key, "Sale") ? "No items are on sale." : "No items found.", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	Titan_FitMenu(menu, "shop list");
	menu.DisplayAt(client, g_iPage[client], MENU_TIME_FOREVER);
	TitanPerf_Log("shop-page", "cache", started);
}

public int Menus_ListHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char id[STORE_ID_LEN];
		menu.GetItem(param, id, sizeof(id));
		g_iPage[client] = menu.Selection;
		Inspect_Show(client, id);
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		g_iPage[client] = 0;
		ShopCategory cat;
		if (Categories_Find(g_sCategory[client], cat))
		{
			Menus_ShowBrowse(client);
		}
		else
		{
			Menus_ShowMain(client); // Hot, On Sale, Newest and a search open from the main menu
		}
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/** Back from the item panel: the list the player came from. */
void Menus_Back(int client)
{
	if (g_sCategory[client][0] == '\0')
	{
		Menus_ShowMain(client);
		return;
	}
	char key[CATEGORY_LEN];
	strcopy(key, sizeof(key), g_sCategory[client]);
	Menus_ShowCategory(client, key);
}

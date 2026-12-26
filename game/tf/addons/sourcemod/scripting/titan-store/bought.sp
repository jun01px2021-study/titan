// titan-store: "Open it now" after buying a chest, a supply fragment or a gift
// card in the shop (#2029), so nobody has to look for it in the inventory. A
// chest or fragment opens like Yes on titan-items' "Open your chest now?": the
// 18+ question where it is due, what was inside, "Open another". Nothing opens
// without a press, and "Not now" goes back to the page of the shop.

enum struct BoughtItem
{
	char inventoryId[32];
	char func[48];
	char name[96];
	char quality[24];
}

/** What the question on screen is about. */
static BoughtItem s_Bought[MAXPLAYERS + 1];

void Bought_ResetClient(int client)
{
	s_Bought[client].inventoryId[0] = '\0';
}

/** Whether titan-items can open this chest or fragment for the player on this server. */
static bool Bought_CanOpenChest(int client, const char[] name)
{
	return GetFeatureStatus(FeatureType_Native, "TitanItems_OpenOfferedChest") == FeatureStatus_Available
		&& GetFeatureStatus(FeatureType_Native, "TitanItems_CanOfferChest") == FeatureStatus_Available
		&& TitanItems_CanOfferChest(client, name);
}

/** Ask whether to open what was bought; false when it is not such an item, or can't be opened here. */
bool Bought_Offer(int client, const char[] inventoryId, const char[] func, const char[] name, const char[] quality, int quantity)
{
	UseKind kind = Use_KindOf(func);
	bool chest = kind == Use_Chest || kind == Use_Fragment;
	if (!chest && kind != Use_GiftCard || chest && !Bought_CanOpenChest(client, name))
	{
		return false;
	}
	strcopy(s_Bought[client].inventoryId, sizeof(BoughtItem::inventoryId), inventoryId);
	strcopy(s_Bought[client].func, sizeof(BoughtItem::func), func);
	strcopy(s_Bought[client].name, sizeof(BoughtItem::name), name);
	strcopy(s_Bought[client].quality, sizeof(BoughtItem::quality), quality);
	char display[160], marked[168];
	Store_DisplayName(quality, name, display, sizeof(display));
	FormatEx(marked, sizeof(marked), FIT_NAME, display);
	Menu menu = new Menu(Bought_Handler);
	if (quantity > 1)
	{
		Titan_MenuTitle(menu, "%T\n \n", "Bought title many", client, marked, quantity);
	}
	else
	{
		Titan_MenuTitle(menu, "%T\n \n", "Bought title one", client, marked);
	}
	Store_AddItem(menu, client, "open", quantity > 1 ? "Bought open one" : "Bought open");
	Store_AddItem(menu, client, "back", "Bought not now");
	menu.ExitButton = false;
	Titan_FitMenu(menu, "bought item");
	menu.Display(client, MENU_TIME_FOREVER);
	return true;
}

public int Bought_Handler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select && Store_IsHuman(client))
	{
		char info[8];
		menu.GetItem(param, info, sizeof(info));
		if (!StrEqual(info, "open") || !Bought_Open(client))
		{
			Menus_Back(client);
		}
	}
	return 0;
}

/** True when what opens now has the screen; false: go on in the shop. */
static bool Bought_Open(int client)
{
	if (s_Bought[client].inventoryId[0] == '\0')
	{
		return false;
	}
	if (Use_KindOf(s_Bought[client].func) != Use_GiftCard)
	{
		return Bought_CanOpenChest(client, s_Bought[client].name)
			&& TitanItems_OpenOfferedChest(client, s_Bought[client].name, false);
	}
	// A gift card answers in chat; the shop stays open, not the inventory.
	if (Use_Start(client, s_Bought[client].inventoryId, s_Bought[client].func, s_Bought[client].name, s_Bought[client].quality))
	{
		g_bUseFromShop[client] = true;
	}
	return false;
}

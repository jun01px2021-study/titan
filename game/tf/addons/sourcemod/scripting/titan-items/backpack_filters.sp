// titan-items: the backpack filters, pick a type (the list of
// categories.sp) or a rarity (split from backpack.sp).

static const char g_Rarities[][] =
{
	"Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic", "Holy", "Divine", "Grand", "Sacred", "Exotic", "Corrupted", "Lost", "Iconic", "Titanium"
};

void Backpack_TypePicker(int client)
{
	Menu menu = new Menu(Backpack_TypePickerHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "Backpack\n \n");
	Categories_AddItems(menu);
	menu.ExitBackButton = true;
	menu.DisplayAt(client, g_Menu[client].typePosition < menu.ItemCount ? g_Menu[client].typePosition : 0, MENU_TIME_FOREVER);
}

public int Backpack_TypePickerHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack && Items_IsHuman(client))
	{
		Backpack_Open(client, View_All, "");
	}
	else if (action == MenuAction_Select && Items_IsHuman(client))
	{
		char type[ITEM_TYPE_LEN];
		menu.GetItem(item, type, sizeof(type));
		g_Menu[client].typePosition = menu.Selection;
		Backpack_Open(client, View_Type, type);
	}
	return 0;
}

void Backpack_RarityPicker(int client)
{
	Menu menu = new Menu(Backpack_RarityPickerHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "Backpack\n \n");
	for (int i = 0; i < sizeof(g_Rarities); i++)
	{
		menu.AddItem(g_Rarities[i], g_Rarities[i]);
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, g_Menu[client].rarityPosition, MENU_TIME_FOREVER);
}

public int Backpack_RarityPickerHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack && Items_IsHuman(client))
	{
		Backpack_Open(client, View_All, "");
	}
	else if (action == MenuAction_Select && Items_IsHuman(client))
	{
		char rarity[32];
		menu.GetItem(item, rarity, sizeof(rarity));
		g_Menu[client].rarityPosition = menu.Selection;
		Backpack_Open(client, View_Rarity, rarity);
	}
	return 0;
}

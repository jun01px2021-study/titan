// titan-items: the backpack filters, pick a type or a rarity (split from backpack.sp).

static const char g_TypeFilters[][][] =
{
	{ "Miscellaneous", "Miscellaneous" }, { "Passive", "Passive" }, { "Consumable", "Consumables" },
	{ "Emote", "Emotes" }, { "Badge", "Badge" }, { "Name Tag", "Name Tags" }, { "Name Dye", "Name Paints" },
	{ "Chat Dye", "Chat Paints" }, { "Battle Call", "Battle Cries" }, { "Medic Cry", "Medic Calls" },
	{ "Taunt Reaction", "Taunt Music" }, { "Ubercharge Reaction", "Ubercharge Music" },
	{ "Death Cry", "Death Cries" }, { "Trail", "Trails" }, { "REM", "Round End Music" },
	{ "Dispenser Theme", "Dispenser Music" }, { "Spawn Music", "Spawn Music" }, { "Upgrade Station Music", "Upgrade Station Music" }, { "Say Sound", "Say Sounds" }, { "Taunt", "Taunts" }, { "Charge Reaction", "Charge Reaction" },
	{ "Weapon", "Weapon" }, { "Prefix Divider", "Prefix Dividers" }, { "Hud Title", "Hud Titles" }, { "Join Message", "Join Messages" },
	{ "Join Team Message", "Join Team Messages" }, { "Leave Message", "Leave Messages" }, { "Death Card", "Death Cards" }, { "Gravestone Message", "Gravestone Messages" },
	{ "Spectator Tag", "Spectator Tags" }, { "Dead Tag", "*DEAD* Tags" }, { "Chat Bubble", "Chat Bubbles" }, { "Building Title", "Building Titles" }, { "Death Ragdoll", "Death Ragdolls" },
	{ "AFK Sprite", "AFK Sprites" }
};

static const char g_Rarities[][] =
{
	"Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic", "Holy", "Divine", "Grand", "Sacred", "Exotic", "Corrupted", "Lost", "Titanium"
};

void Backpack_TypePicker(int client)
{
	Menu menu = new Menu(Backpack_TypePickerHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "Backpack\n \n");
	for (int i = 0; i < sizeof(g_TypeFilters); i++)
	{
		menu.AddItem(g_TypeFilters[i][0], g_TypeFilters[i][1]);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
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
	menu.Display(client, MENU_TIME_FOREVER);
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
		Backpack_Open(client, View_Rarity, rarity);
	}
	return 0;
}

// titan-cosmetics: `!taunt <name>` (titantf/titan#1915): one taunt plays at
// once, several show a list with only those. Only the taunts !taunt lists for
// the player's class: the game's (taunt_data.sp) and ours (custom_taunts.sp).
// A whole name plays that taunt, whatever else fits. One of ours that the player
// has to buy first opens in the shop, for every class and also while dead (#1972).

/** A hit is a row of g_iTauntIds, or this plus the row of a custom taunt. */
#define TAUNT_HIT_CUSTOM 1000

/** Search for what stands after !taunt. False when the full menu is to open: nothing typed or nothing found. */
bool Taunt_Search(int client)
{
	char typed[SEARCH_TYPED_LEN];
	if (!Search_Argument(typed, sizeof(typed)))
	{
		return false;
	}
	TFClassType class = TF2_GetPlayerClass(client);
	int exact = Taunt_Exact(typed, class);
	if (exact != -1)
	{
		Taunt_PlayHit(client, exact);
		return true;
	}
	CosSearch_Begin(typed);
	for (int i = 0; i < g_iCustomTaunts; i++)
	{
		if (CustomTaunts_Offered(i, class))
		{
			CosSearch_Add(TAUNT_HIT_CUSTOM + i, CosSearch_Fit(g_sCtName[i]));
		}
	}
	for (int i = 0; i < sizeof(g_iTauntIds); i++)
	{
		if (g_iTauntClasses[i] == 0 || g_iTauntClasses[i] == view_as<int>(class))
		{
			CosSearch_Add(i, CosSearch_Fit(g_sTauntNames[i]));
		}
	}
	int count = Search_Keep(client, SearchKind_Taunt, typed);
	if (count == 0)
	{
		Search_NotFound(client, "taunt for your class");
		return false;
	}
	if (count == 1)
	{
		Taunt_PlayHit(client, Search_Hit(client, 0));
	}
	else
	{
		Taunt_HitMenu(client, 0);
	}
	return true;
}

/** The hit whose whole name or command was typed; -1 when there is none. */
static int Taunt_Exact(const char[] typed, TFClassType class)
{
	for (int i = 0; i < g_iCustomTaunts; i++)
	{
		if (TitanSearch_Same(g_sCtSlug[i], typed) || TitanSearch_Same(g_sCtName[i], typed))
		{
			return TAUNT_HIT_CUSTOM + i;
		}
	}
	for (int i = 0; i < sizeof(g_iTauntIds); i++)
	{
		if ((g_iTauntClasses[i] == 0 || g_iTauntClasses[i] == view_as<int>(class)) && TitanSearch_Same(g_sTauntNames[i], typed))
		{
			return i;
		}
	}
	return -1;
}

static void Taunt_PlayHit(int client, int hit)
{
	if (hit >= TAUNT_HIT_CUSTOM && CustomTaunts_OpenShop(client, hit - TAUNT_HIT_CUSTOM))
	{
		return;
	}
	if (!IsPlayerAlive(client))
	{
		Cosmetics_Reply(client, "You must be alive to taunt.");
	}
	else if (hit >= TAUNT_HIT_CUSTOM)
	{
		char info[12];
		FormatEx(info, sizeof(info), CT_MENU_PREFIX ... "%d", hit - TAUNT_HIT_CUSTOM);
		CustomTaunts_OnMenu(client, info);
	}
	else if (!Taunt_Execute(client, g_iTauntIds[hit]))
	{
		Cosmetics_Reply(client, "That taunt can't start right now.");
	}
}

/** Only what the search found. */
static void Taunt_HitMenu(int client, int position)
{
	int count = Search_Count(client, SearchKind_Taunt);
	if (count == 0)
	{
		Taunt_Menu(client, 0);
		return;
	}
	Menu menu = new Menu(Menu_TauntHits);
	Search_Title(menu, client, "Taunts");
	char info[12], label[64];
	for (int i = 0; i < count; i++)
	{
		int hit = Search_Hit(client, i);
		if (hit >= TAUNT_HIT_CUSTOM)
		{
			FormatEx(label, sizeof(label), "%s (titan.tf)", g_sCtName[hit - TAUNT_HIT_CUSTOM]);
		}
		else
		{
			TitanMenu_Fit(label, sizeof(label), g_sTauntNames[hit]);
		}
		IntToString(hit, info, sizeof(info));
		menu.AddItem(info, label);
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, position, MENU_TIME_FOREVER);
}

public int Menu_TauntHits(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		Taunt_Menu(client, 0);
	}
	else if (action == MenuAction_Select)
	{
		char info[12];
		menu.GetItem(item, info, sizeof(info));
		int hit = StringToInt(info);
		Taunt_PlayHit(client, hit);
		if (hit < TAUNT_HIT_CUSTOM) // as in !taunt: our own dances close the menu
		{
			Taunt_HitMenu(client, menu.Selection);
		}
	}
	return 0;
}

// titan-saysounds: !sounds, the list of every sound. The player's own come
// first. Picking a sound they can play plays it; another one opens in the shop.
// `!sounds <name>` lists the sounds that fit, or picks the only one (#1915). A
// whole word or name picks that sound, whatever else fits (#1972).

static char s_sTyped[MAXPLAYERS + 1][TITAN_SEARCH_LEN]; // what the open list searches ("" = all sounds)

void Menu_Init()
{
	RegConsoleCmd("sm_sounds", Command_Sounds, "Open the list of say sounds: sm_sounds [name]");
	RegConsoleCmd("sm_sound_menu", Command_Sounds, "Open the list of say sounds: sm_sounds [name]");
	RegConsoleCmd("sm_sound_list", Command_Sounds, "Open the list of say sounds: sm_sounds [name]");
}

public Action Command_Sounds(int client, int args)
{
	if (Say_OldPluginRuns())
	{
		return Plugin_Continue;
	}
	if (client == 0)
	{
		for (int i = 0; i < g_iSounds; i++)
		{
			PrintToServer("%s: type %s", g_sName[i], g_sWord[i]);
		}
		return Plugin_Handled;
	}
	if (Say_IsHuman(client))
	{
		Owned_Refresh(client);
		Menu_Search(client);
	}
	return Plugin_Handled;
}

void Menu_ResetClient(int client)
{
	s_sTyped[client][0] = '\0';
}

/** Reads the text of the command: one hit is picked at once, else the list opens. */
static void Menu_Search(int client)
{
	char typed[TITAN_SEARCH_LEN];
	GetCmdArgString(typed, sizeof(typed));
	StripQuotes(typed);
	TrimString(typed);
	s_sTyped[client][0] = '\0';
	if (typed[0] != '\0')
	{
		int exact = Menu_Exact(typed);
		if (exact != -1)
		{
			Menu_Pick(client, exact);
			return;
		}
		int hits = 0, hit = -1;
		for (int i = 0; i < g_iSounds && hits < 2; i++)
		{
			if (Menu_Fit(i, typed) != TitanFit_None)
			{
				hits++;
				hit = i;
			}
		}
		if (hits == 1)
		{
			Menu_Pick(client, hit);
			return;
		}
		if (hits == 0)
		{
			Titan_PrintToChat(client, "No say sound is called \"%s\". Here are all of them.", typed);
		}
		else
		{
			strcopy(s_sTyped[client], sizeof(s_sTyped[]), typed);
		}
	}
	Menu_Show(client, 0);
}

/** The sound with exactly this word, else with exactly this name; -1 when there is none. */
static int Menu_Exact(const char[] typed)
{
	int named = -1;
	for (int i = 0; i < g_iSounds; i++)
	{
		if (TitanSearch_Same(g_sWord[i], typed))
		{
			return i;
		}
		if (named == -1 && TitanSearch_Same(g_sName[i], typed))
		{
			named = i;
		}
	}
	return named;
}

/** How well a sound fits what was typed, by its name and its word (TitanFit_*). */
static int Menu_Fit(int sound, const char[] typed)
{
	char names[SAY_WORD_LEN * 2];
	FormatEx(names, sizeof(names), "%s|%s", g_sName[sound], g_sWord[sound]);
	return TitanSearch_Fit(names, typed);
}

static void Menu_Show(int client, int first)
{
	Menu menu = new Menu(Menu_OnSounds);
	if (s_sTyped[client][0] == '\0')
	{
		TitanMenu_SetTitle(menu, "Say sounds", "Type the word or pick it here.");
		Menu_AddSounds(menu, client, true, TitanFit_None);
		Menu_AddSounds(menu, client, false, TitanFit_None);
	}
	else
	{
		Titan_MenuTitle(menu, "Say sounds -> %s\nType the word or pick it here.", s_sTyped[client]);
		Menu_AddSounds(menu, client, true, TitanFit_Word);
		Menu_AddSounds(menu, client, false, TitanFit_Word);
		Menu_AddSounds(menu, client, true, TitanFit_Inside);
		Menu_AddSounds(menu, client, false, TitanFit_Inside);
	}
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

/**
 * Add the sounds the player owns, or the other ones with their price, that fit
 * the search as `fit`. Without a search every sound is TitanFit_None.
 */
static void Menu_AddSounds(Menu menu, int client, bool owned, int fit)
{
	char info[8], line[64], itemRef[32], cost[24];
	int price;
	for (int i = 0; i < g_iSounds; i++)
	{
		if (Owned_Has(client, i) != owned || Menu_Fit(i, s_sTyped[client]) != fit)
		{
			continue;
		}
		if (owned)
		{
			FormatEx(line, sizeof(line), "%s (yours)", g_sWord[i]);
		}
		else if (Say_FindItem(i, itemRef, sizeof(itemRef), price))
		{
			Titan_FormatCredits(price, cost, sizeof(cost));
			FormatEx(line, sizeof(line), "%s - %s", g_sWord[i], cost);
		}
		else
		{
			strcopy(line, sizeof(line), g_sWord[i]);
		}
		IntToString(i, info, sizeof(info));
		menu.AddItem(info, line);
	}
}

public int Menu_OnSounds(Menu menu, MenuAction action, int client, int choice)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char info[8];
		menu.GetItem(choice, info, sizeof(info));
		// An item's shop page takes the place of the list.
		if (Menu_Pick(client, StringToInt(info)))
		{
			Menu_Show(client, menu.Selection);
		}
	}
	return 0;
}

/** Plays the sound, or opens its shop page when the player has to buy it first: false then. */
static bool Menu_Pick(int client, int sound)
{
	char itemRef[32];
	int price;
	if (!Play_MayUse(client, sound) && Owned_Known(client)
		&& Say_FindItem(sound, itemRef, sizeof(itemRef), price) && TitanStore_InspectItem(client, itemRef))
	{
		LogMessage("shop page: \"%L\" %s", client, g_sSlug[sound]);
		return false;
	}
	Play_Try(client, sound, true);
	return true;
}

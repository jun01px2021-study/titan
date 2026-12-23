// titan-saysounds: !sounds, the list of every sound. The player's own come
// first. Picking a sound they can play plays it; another one opens in the shop.

void Menu_Init()
{
	RegConsoleCmd("sm_sounds", Command_Sounds, "Open the list of say sounds.");
	RegConsoleCmd("sm_sound_menu", Command_Sounds, "Open the list of say sounds.");
	RegConsoleCmd("sm_sound_list", Command_Sounds, "Open the list of say sounds.");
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
		Menu_Show(client, 0);
	}
	return Plugin_Handled;
}

static void Menu_Show(int client, int first)
{
	Menu menu = new Menu(Menu_OnSounds);
	TitanMenu_SetTitle(menu, "Say sounds", "Type the word or pick it here.");
	Menu_AddSounds(menu, client, true);
	Menu_AddSounds(menu, client, false);
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

/** Add the sounds the player owns, or the other ones with their price. */
static void Menu_AddSounds(Menu menu, int client, bool owned)
{
	char info[8], line[64], itemRef[32];
	int price;
	for (int i = 0; i < g_iSounds; i++)
	{
		if (Owned_Has(client, i) != owned)
		{
			continue;
		}
		if (owned)
		{
			FormatEx(line, sizeof(line), "%s (yours)", g_sWord[i]);
		}
		else if (Say_FindItem(i, itemRef, sizeof(itemRef), price))
		{
			FormatEx(line, sizeof(line), "%s - $%d.%02d", g_sWord[i], price / 100, price % 100);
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
		char info[8], itemRef[32];
		menu.GetItem(choice, info, sizeof(info));
		int sound = StringToInt(info);
		int price;
		// An item's shop page takes the place of the list.
		if (!Play_MayUse(client, sound) && Owned_Known(client)
			&& Say_FindItem(sound, itemRef, sizeof(itemRef), price) && TitanStore_InspectItem(client, itemRef))
		{
			return 0;
		}
		Play_Try(client, sound);
		Menu_Show(client, menu.Selection);
	}
	return 0;
}

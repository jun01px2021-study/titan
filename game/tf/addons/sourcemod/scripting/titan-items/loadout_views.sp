// titan-items: the loadout screens (#1914). `!loadout` opens the groups of
// slots, a group lists its slots with what they hold, and `!loadout <name>`
// goes straight to a slot or lists what fits (rules: loadout-find-pure.sp).
// Every screen keeps the keys of the legacy panel: 1-6 rows, 7 the preset,
// 8 back, 9 next, 0 close. Loadout_Menu draws the screen the player was on, so
// Back from an item returns to the search or group it was opened from. What a screen lists: loadout_find.sp.

/** The rows on screen, so a key opens what the player saw. */
static char s_Shown[MAXPLAYERS + 1][LOADOUT_ROWS_PER_PAGE][SLOT_KEY_LEN];

/* ---- Rows ---- */

/** A filled slot as the menu names it: "↻ Rare Unusual Title: Boss (Burning Flames)" (#1724). */
static void Loadout_SlotText(int client, const char[] key, int i, char[] out, int maxlen)
{
	char path[64], effect[ITEM_EFFECT_LEN];
	Format(path, sizeof(path), "loadout.slots.%s.unusualName", key);
	if (!g_bApi || !TitanAPI_GetString(client, path, effect, sizeof(effect)))
	{
		effect[0] = '\0';
	}
	Format(out, maxlen, "%s%s %s%s", g_bSlotRandom[client][i] ? "↻ " : "", g_sSlotQuality[client][i],
		effect[0] != '\0' ? "Unusual " : "", g_sSlotName[client][i]);
	if (effect[0] != '\0')
	{
		Format(out, maxlen, "%s (%s)", out, effect);
	}
	Titan_RemoveHexColors(out, maxlen);
}

/** The line of the numbered slots of a kind: "Emote 1-8: 3 in use". */
static void Loadout_FamilyText(int client, const char[] family, char[] out, int maxlen)
{
	char key[SLOT_KEY_LEN], other[SLOT_KEY_LEN], label[64], filter[ITEM_TYPE_LEN], name[64];
	int count = 0;
	int used = 0;
	for (int row = 0; row < Slots_MenuCount(); row++)
	{
		if (!Slots_MenuRow(row, key, sizeof(key), label, sizeof(label), filter, sizeof(filter)) || !Loadout_IsNumbered(key))
		{
			continue;
		}
		LoadoutFind_Family(key, other, sizeof(other));
		if (!StrEqual(other, family))
		{
			continue;
		}
		count++;
		LoadoutFind_Family(label, name, sizeof(name));
		int i = Slots_IndexOf(key);
		if (i >= 0 && (g_bSlotFilled[client][i] || g_bSlotRandom[client][i]))
		{
			used++;
		}
	}
	FormatEx(out, maxlen, "%s 1-%d: %d in use", name, count, used);
}

static void Loadout_RowText(int client, const char[] key, char[] out, int maxlen)
{
	if (key[0] == LOADOUT_FAMILY_MARK)
	{
		Loadout_FamilyText(client, key[1], out, maxlen);
		return;
	}
	if (StrContains(key, LOADOUT_LINK_MARK) == 0)
	{
		for (int i = 0; i < sizeof(g_LoadoutLinks); i++)
		{
			if (StrEqual(key[strlen(LOADOUT_LINK_MARK)], g_LoadoutLinks[i][0]))
			{
				strcopy(out, maxlen, g_LoadoutLinks[i][1]);
				return;
			}
		}
	}
	if (StrEqual(key, LOADOUT_UNEQUIP_ROW))
	{
		strcopy(out, maxlen, "[Unequip All]");
		return;
	}
	if (StrEqual(key, SLOTS_WEAPONS))
	{
		strcopy(out, maxlen, "Weapons: Titan's or your own");
		return;
	}
	char label[64], filter[ITEM_TYPE_LEN], text[256];
	Slots_MenuRowOf(key, label, sizeof(label), filter, sizeof(filter));
	int i = Slots_IndexOf(key);
	if (i < 0 || (!g_bSlotFilled[client][i] && !g_bSlotRandom[client][i]))
	{
		Format(text, sizeof(text), "%s: -", label);
	}
	else if (!g_bSlotFilled[client][i])
	{
		Format(text, sizeof(text), "%s: ↻", label);
	}
	else
	{
		char worn[256];
		Loadout_SlotText(client, key, i, worn, sizeof(worn));
		Format(text, sizeof(text), "%s: %s", label, worn);
	}
	TitanMenu_Fit(out, maxlen, text, LOADOUT_ROW_WIDTH);
}

/* ---- Screens ---- */

/** Draw the loadout screen the player is on. */
void Loadout_Menu(int client)
{
	g_Menu[client].region[0] = '\0';
	if (g_Menu[client].loadoutView == LoadoutView_Home)
	{
		Loadout_Home(client);
		return;
	}
	ArrayList rows = Loadout_Rows(client);
	if (rows.Length == 0)
	{
		delete rows;
		Loadout_SetView(client, LoadoutView_Home);
		Loadout_Home(client);
		return;
	}
	int pages = (rows.Length + LOADOUT_ROWS_PER_PAGE - 1) / LOADOUT_ROWS_PER_PAGE;
	int page = g_Menu[client].loadoutPage;
	if (page < 0 || page >= pages)
	{
		page = 0;
		g_Menu[client].loadoutPage = 0;
	}
	char path[128], text[256];
	Loadout_Path(client, path, sizeof(path));
	Panel panel = TitanMenu_Page(path, page + 1, pages);
	for (int i = 0; i < LOADOUT_ROWS_PER_PAGE; i++)
	{
		int row = page * LOADOUT_ROWS_PER_PAGE + i;
		s_Shown[client][i][0] = '\0';
		if (row < rows.Length)
		{
			rows.GetString(row, s_Shown[client][i], sizeof(s_Shown[][]));
			Loadout_RowText(client, s_Shown[client][i], text, sizeof(text));
			panel.CurrentKey = i + 1;
			panel.DrawItem(text);
		}
	}
	delete rows;
	Loadout_DrawPreset(client, panel);
	panel.CurrentKey = TITAN_MENU_KEY_BACK;
	panel.DrawItem(page > 0 ? "[< Prev Page]" : "[< Back]", ITEMDRAW_CONTROL);
	if (page + 1 < pages)
	{
		panel.CurrentKey = TITAN_MENU_KEY_NEXT;
		panel.DrawItem("[> Next Page]", ITEMDRAW_CONTROL);
	}
	panel.CurrentKey = TITAN_MENU_KEY_EXIT;
	panel.DrawItem("[Close]", ITEMDRAW_CONTROL);
	panel.Send(client, Loadout_PanelHandler, MENU_TIME_FOREVER);
	delete panel;
}

/** The title of a list: "Loadout -> Music and sounds". */
static void Loadout_Path(int client, char[] out, int maxlen)
{
	char name[64];
	switch (g_Menu[client].loadoutView)
	{
		case LoadoutView_Group:
		{
			LoadoutFind_GroupName(g_Menu[client].loadoutGroup, name, sizeof(name));
		}
		case LoadoutView_Found:
		{
			FormatEx(name, sizeof(name), "\"%s\"", g_Menu[client].loadoutFind);
		}
		case LoadoutView_Closest:
		{
			strcopy(name, sizeof(name), "Closest names");
		}
		case LoadoutView_Family:
		{
			char key[SLOT_KEY_LEN], label[64], filter[ITEM_TYPE_LEN];
			FormatEx(key, sizeof(key), "%s1", g_Menu[client].loadoutFamily);
			Slots_MenuRowOf(key, label, sizeof(label), filter, sizeof(filter));
			LoadoutFind_Family(label, name, sizeof(name));
		}
		default:
		{
			strcopy(name, sizeof(name), "All slots");
		}
	}
	FormatEx(out, maxlen, "Loadout -> %s", name);
}

static void Loadout_DrawPreset(int client, Panel panel)
{
	char text[TITAN_PRESET_NAME_LEN + 24], name[TITAN_PRESET_NAME_LEN];
	Slots_PresetName(client, name, sizeof(name));
	FormatEx(text, sizeof(text), "[Current Preset: %s]", name);
	panel.DrawText(" ");
	panel.CurrentKey = LOADOUT_ROWS_PER_PAGE + 1;
	panel.DrawItem(text, ITEMDRAW_CONTROL);
}

/** The first screen: groups of slots, the preset, Unequip All (Back when the store hub opened it) and the TF2 loadout. */
static void Loadout_Home(int client)
{
	Panel panel = TitanMenu_Page("Loadout\nFind a slot: !loadout trail");
	char text[64];
	for (int group = 0; group < LoadoutGroup_Count; group++)
	{
		LoadoutFind_GroupName(group, text, sizeof(text));
		panel.DrawItem(text);
	}
	panel.CurrentKey = LOADOUT_ROWS_PER_PAGE;
	panel.DrawItem("All slots");
	Loadout_DrawPreset(client, panel);
	panel.CurrentKey = TITAN_MENU_KEY_BACK;
	panel.DrawItem(g_Menu[client].storeLoadout ? "[< Back]" : "[Unequip All]", ITEMDRAW_CONTROL);
	if (CommandExists("sm_tf2loadout"))
	{
		panel.CurrentKey = TITAN_MENU_KEY_NEXT;
		panel.DrawItem("[> TF2 Loadouts]", ITEMDRAW_CONTROL); // titan-tf2loadout (#1726)
	}
	panel.CurrentKey = TITAN_MENU_KEY_EXIT;
	panel.DrawItem("[Close]", ITEMDRAW_CONTROL);
	panel.Send(client, Loadout_HomeHandler, MENU_TIME_FOREVER);
	delete panel;
}

/* ---- Keys ---- */

public int Loadout_HomeHandler(Menu menu, MenuAction action, int client, int key)
{
	if (action != MenuAction_Select || !Items_IsHuman(client))
	{
		return 0;
	}
	if (key >= 1 && key <= LoadoutGroup_Count)
	{
		Loadout_SetView(client, LoadoutView_Group);
		g_Menu[client].loadoutGroup = key - 1;
		Loadout_Menu(client);
	}
	else if (key == LOADOUT_ROWS_PER_PAGE)
	{
		Loadout_SetView(client, LoadoutView_All);
		Loadout_Menu(client);
	}
	else if (key == LOADOUT_ROWS_PER_PAGE + 1)
	{
		Presets_Menu(client);
	}
	else if (key == TITAN_MENU_KEY_BACK)
	{
		if (g_Menu[client].storeLoadout)
		{
			Store_Menu(client); // Unequip All is the last row of "All slots"
		}
		else
		{
			Loadout_UnequipAllConfirm(client);
		}
	}
	else if (key == TITAN_MENU_KEY_NEXT)
	{
		FakeClientCommand(client, "sm_tf2loadout");
	}
	return 0;
}

public int Loadout_PanelHandler(Menu menu, MenuAction action, int client, int key)
{
	if (action != MenuAction_Select || !Items_IsHuman(client))
	{
		return 0;
	}
	if (key >= 1 && key <= LOADOUT_ROWS_PER_PAGE)
	{
		char row[SLOT_KEY_LEN];
		strcopy(row, sizeof(row), s_Shown[client][key - 1]);
		if (row[0] != '\0')
		{
			Loadout_OpenRow(client, row);
		}
	}
	else if (key == LOADOUT_ROWS_PER_PAGE + 1)
	{
		Presets_Menu(client);
	}
	else if (key == TITAN_MENU_KEY_BACK)
	{
		Loadout_Back(client);
	}
	else if (key == TITAN_MENU_KEY_NEXT)
	{
		g_Menu[client].loadoutPage++;
		Loadout_Menu(client);
	}
	return 0;
}

/** Key 8: the page before, then the list a kind was opened from, then the groups. */
static void Loadout_Back(int client)
{
	if (g_Menu[client].loadoutPage > 0)
	{
		g_Menu[client].loadoutPage--;
	}
	else if (g_Menu[client].loadoutView == LoadoutView_Family)
	{
		Loadout_SetView(client, g_Menu[client].loadoutParent);
		g_Menu[client].loadoutPage = g_Menu[client].loadoutParentPage;
	}
	else
	{
		Loadout_SetView(client, LoadoutView_Home);
	}
	Loadout_Menu(client);
}

/** Open a row: the item in a slot, the items an empty slot takes, a kind's slots, or another menu. */
void Loadout_OpenRow(int client, const char[] key)
{
	if (key[0] == LOADOUT_FAMILY_MARK)
	{
		g_Menu[client].loadoutParent = g_Menu[client].loadoutView;
		g_Menu[client].loadoutParentPage = g_Menu[client].loadoutPage;
		strcopy(g_Menu[client].loadoutFamily, sizeof(g_Menu[].loadoutFamily), key[1]);
		Loadout_SetView(client, LoadoutView_Family);
		Loadout_Menu(client);
		return;
	}
	if (StrContains(key, LOADOUT_LINK_MARK) == 0)
	{
		FakeClientCommand(client, "%s", key[strlen(LOADOUT_LINK_MARK)]);
		return;
	}
	if (StrEqual(key, LOADOUT_UNEQUIP_ROW))
	{
		Loadout_UnequipAllConfirm(client);
		return;
	}
	if (StrEqual(key, SLOTS_WEAPONS))
	{
		TitanRobotWeapons_OwnMenu(client); // "use my own TF2 weapon" per slot (#1851)
		return;
	}
	char label[64], filter[ITEM_TYPE_LEN];
	if (!Slots_MenuRowOf(key, label, sizeof(label), filter, sizeof(filter)))
	{
		Loadout_Menu(client); // a slot of the API that is gone
		return;
	}
	g_Menu[client].fromLoadout = true;
	g_Menu[client].titleList = false;
	strcopy(g_Menu[client].region, sizeof(g_Menu[].region), key);
	int i = Slots_IndexOf(key);
	if (i < 0 || !g_bSlotFilled[client][i] || g_bSlotRandom[client][i])
	{
		Backpack_Open(client, View_Type, filter);
		return;
	}
	strcopy(g_Menu[client].filter, sizeof(g_Menu[].filter), filter);
	g_Menu[client].view = View_Type;
	g_Menu[client].page = 1; // where "Pick another" of the inspect panel starts
	g_Menu[client].listPosition = 0;
	Inspect_OpenByRef(client, g_sSlotRef[client][i]);
}

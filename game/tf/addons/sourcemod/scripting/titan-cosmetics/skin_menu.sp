// titan-cosmetics: the !skins menu. It has the role filters of !pets (titan/rolemenu.inc, #1683): the groups,
// then a list per group. What a skin is, who it fits and how it is saved: skin.sp.

static Cookie s_hLastGroup;
static int s_iLastGroup[MAXPLAYERS + 1]; // the list opened last, -1 = none yet, or not read

void SkinMenu_Init()
{
	if (GetFeatureStatus(FeatureType_Native, "Cookie.Cookie") == FeatureStatus_Available)
	{
		s_hLastGroup = new Cookie("titan_skins_list", "The list !skins opens", CookieAccess_Private);
	}
	LogMessage("skins: titan-cosmetics %s, !skins has the role filters of !pets: %d Free Skins and %d Titan+ Skins, last list %s",
		TITAN_VERSION, sizeof(g_sSkinFree), 1 + sizeof(g_sStatueSkin) + sizeof(g_sSkinPlus), s_hLastGroup != null ? "saved" : "not saved (no clientprefs)");
}

void SkinMenu_Reset(int client)
{
	s_iLastGroup[client] = -1;
}

/** The menu row of the "Skin Covers Weapons" switch (skin_weapons.sp), told apart from a group's number. */
#define SKIN_WEAPONS_ROW "#weapons"
#define SKIN_NONE ":" // the "Default" row

public Action Command_Skins(int client, int args)
{
	if (!Cosmetics_IsHuman(client))
	{
		return Plugin_Handled;
	}
	if (TF2_GetPlayerClass(client) == TFClass_Unknown)
	{
		Cosmetics_Reply(client, "Your current class is not valid for updating your skin. Please join a team and respawn.");
		return Plugin_Handled;
	}
	if (Cosmetics_NoSkinMode())
	{
		Cosmetics_Reply(client, "This gamemode does not support skins. Skins will not appear while playing in this gamemode.");
	}
	if (Cosmetics_BossMode())
	{
		Cosmetics_Reply(client, "This gamemode does not support skins as boss. Skins will not appear while playing as BOSS in this gamemode.");
	}
	int group = Skin_LastGroup(client);
	int count[GROUP_COUNT];
	Skin_Count(Skin_ClassIndex(client), count);
	if (group != -1 && count[group] > 0)
	{
		Skin_List(client, group, 0);
	}
	else
	{
		Skin_Menu(client, 0);
	}
	return Plugin_Handled;
}

/** The list the player had open last, -1 for none: `!skins` opens it again (#1683). */
static int Skin_LastGroup(int client)
{
	if (s_iLastGroup[client] == -1 && s_hLastGroup != null && AreClientCookiesCached(client))
	{
		char value[8];
		s_hLastGroup.Get(client, value, sizeof(value));
		int group;
		if (StringToIntEx(value, group) > 0 && group >= 0 && group < GROUP_COUNT)
		{
			s_iLastGroup[client] = group;
		}
	}
	return s_iLastGroup[client];
}

static void Skin_SetLastGroup(int client, int group)
{
	if (Skin_LastGroup(client) == group)
	{
		return;
	}
	s_iLastGroup[client] = group;
	if (s_hLastGroup != null && AreClientCookiesCached(client))
	{
		char value[8];
		IntToString(group, value, sizeof(value));
		s_hLastGroup.Set(client, value);
	}
}

/** Who may have a skin of the menu: GROUP_FREE or GROUP_PLUS (titan/rolemenu.inc). */
int Skin_Group(const char[] model)
{
	bool plus = false;
	return Skin_IsSpecial(model) || (Skin_NativeClass(model, plus) != -1 && plus) ? GROUP_PLUS : GROUP_FREE;
}

static bool Skin_Allowed(int client, int group)
{
	return group == GROUP_FREE || (group == GROUP_PLUS && g_Cos[client].plus);
}

/** How many skins each list has for this class. */
static void Skin_Count(int cls, int count[GROUP_COUNT])
{
	for (int i = 0; i < sizeof(g_sSkinFree); i++)
	{
		if (Skin_Fits(g_sSkinFree[i], cls))
		{
			count[GROUP_FREE]++;
		}
	}
	count[GROUP_PLUS] = 1 + sizeof(g_sStatueSkin); // with "Random"
	for (int i = 0; i < sizeof(g_sSkinPlus); i++)
	{
		if (Skin_Fits(g_sSkinPlus[i], cls))
		{
			count[GROUP_PLUS]++;
		}
	}
}

/** The menu name of a skin; "Random" and the statue skins are their own name. */
static void Skin_Name(const char[] model, char[] name, int size)
{
	strcopy(name, size, model);
	for (int i = 0; i < sizeof(g_sSkinFree); i++)
	{
		if (StrEqual(model, g_sSkinFree[i], false))
		{
			strcopy(name, size, g_sSkinFreeNames[i]);
		}
	}
	for (int i = 0; i < sizeof(g_sSkinPlus); i++)
	{
		if (StrEqual(model, g_sSkinPlus[i], false))
		{
			strcopy(name, size, g_sSkinPlusNames[i]);
		}
	}
}

static void Skin_Title(int client, Menu menu, const char[] title, const char[] current)
{
	int cls = Skin_ClassIndex(client);
	if (current[0] == '\0')
	{
		Titan_MenuTitle(menu, "Skin Changer - %s\n%s's Skin: Default", title, g_sClassNames[cls]);
		return;
	}
	char name[64];
	Skin_Name(current, name, sizeof(name));
	if (Skin_Allowed(client, Skin_Group(current)))
	{
		Titan_MenuTitle(menu, "Skin Changer - %s\n%s's Skin: %s", title, g_sClassNames[cls], name);
	}
	else
	{
		Titan_MenuTitle(menu, "Skin Changer - %s\nSaved Skin: %s (needs Titan+)", title, name);
	}
}

/** The groups, each opens its list: the filters of !pets (#1683). */
void Skin_Menu(int client, int position)
{
	char current[SKIN_VALUE_MAX], label[64];
	Skin_Current(client, current, sizeof(current));
	Menu menu = new Menu(Menu_Skins);
	Skin_Title(client, menu, "Skins", current);
	bool none = current[0] == '\0';
	RoleMenu_Label(label, sizeof(label), "Default", GROUP_FREE, true, none);
	menu.AddItem(SKIN_NONE, label, none ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	int count[GROUP_COUNT];
	Skin_Count(Skin_ClassIndex(client), count);
	RoleMenu_AddGroups(menu, "Skins", count);
	if (g_Cos[client].plus)
	{
		Format(label, sizeof(label), "Skin Covers Weapons: %s", SkinWeapons_On(client) ? "On" : "Off");
	}
	else
	{
		RoleMenu_Label(label, sizeof(label), "Skin Covers Weapons", GROUP_PLUS, false);
	}
	menu.AddItem(SKIN_WEAPONS_ROW, label, g_Cos[client].plus ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	menu.DisplayAt(client, position, MENU_TIME_FOREVER);
}

public int Menu_Skins(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char info[16];
		menu.GetItem(item, info, sizeof(info));
		if (StrEqual(info, SKIN_WEAPONS_ROW))
		{
			SkinWeapons_Toggle(client);
		}
		else if (StrEqual(info, SKIN_NONE))
		{
			Skin_Set(client, "", "");
		}
		else
		{
			Skin_List(client, StringToInt(info), 0);
			return 0;
		}
		Skin_Menu(client, menu.Selection);
	}
	return 0;
}

static void Skin_AddRow(int client, Menu menu, const char[] current, const char[] model, const char[] name)
{
	int group = Skin_Group(model);
	bool allowed = Skin_Allowed(client, group);
	bool equipped = allowed && StrEqual(current, model);
	char label[128];
	// A locked skin can be chosen: the answer says how to get Titan+.
	RoleMenu_Label(label, sizeof(label), name, group, allowed, equipped, TITAN_MENU_WIDTH);
	menu.AddItem(model, label, equipped ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
}

/** The skins of one group that fit the player's class. */
void Skin_List(int client, int group, int position)
{
	Skin_SetLastGroup(client, group);
	int cls = Skin_ClassIndex(client);
	char current[SKIN_VALUE_MAX], title[64];
	Skin_Current(client, current, sizeof(current));
	Menu menu = new Menu(Menu_SkinList);
	menu.ExitBackButton = true;
	RoleMenu_GroupTitle(title, sizeof(title), group, "Skins");
	Skin_Title(client, menu, title, current);
	if (group == GROUP_FREE)
	{
		for (int i = 0; i < sizeof(g_sSkinFree); i++)
		{
			if (Skin_Fits(g_sSkinFree[i], cls))
			{
				Skin_AddRow(client, menu, current, g_sSkinFree[i], g_sSkinFreeNames[i]);
			}
		}
	}
	else
	{
		Skin_AddRow(client, menu, current, "Random", "Random");
		for (int i = 0; i < sizeof(g_sStatueSkin); i++)
		{
			Skin_AddRow(client, menu, current, g_sStatueSkin[i], g_sStatueSkin[i]);
		}
		for (int i = 0; i < sizeof(g_sSkinPlus); i++)
		{
			if (Skin_Fits(g_sSkinPlus[i], cls))
			{
				Skin_AddRow(client, menu, current, g_sSkinPlus[i], g_sSkinPlusNames[i]);
			}
		}
	}
	menu.DisplayAt(client, position, MENU_TIME_FOREVER);
}

public int Menu_SkinList(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		Skin_Menu(client, 0);
	}
	else if (action == MenuAction_Select)
	{
		char model[SKIN_VALUE_MAX], name[64];
		menu.GetItem(item, model, sizeof(model));
		Skin_Name(model, name, sizeof(name));
		int group = Skin_Group(model);
		if (Skin_Allowed(client, group)) // Titan+ may have ended while the menu was open
		{
			Skin_Set(client, model, name);
		}
		else
		{
			LogMessage("skins: player #%d: %s refused, no access", GetClientUserId(client), name);
			RoleMenu_Refuse(client, name, "skin", group, g_Cos[client].loaded);
		}
		Skin_List(client, group, menu.Selection);
	}
	return 0;
}

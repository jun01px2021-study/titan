// titan-seasonal: the menu of the themes (titantf/titan#330): !themes, and "Map
// themes" under Server Commands in the admin menu (testmenu.sp of titan-admin).
// First the theme, then for how long: this map now, this map always or every map
// of this server until it is turned off. One admin at a time can also look at a
// theme alone for a while: its sky, its colours and its fog. Its light is not in
// there, the game has one light for everyone, nor is what falls.

#define THEME_PREVIEW_TIME  20.0

static Handle s_hPreview;

void ThemeMenu_Init()
{
	RegAdminCmd("sm_themes", Command_Themes, ADMFLAG_CONFIG, "Menu to choose the sky, light and fog of this map or of every map");
}

void ThemeMenu_OnMapStart()
{
	s_hPreview = null; // the map change stopped it
}

public Action Command_Themes(int client, int args)
{
	if (client == 0)
	{
		Seasonal_Reply(client, "The menu is for players. Here: %s", THEME_USAGE);
		return Plugin_Handled;
	}
	ThemeMenu_Show(client);
	return Plugin_Handled;
}

void ThemeMenu_Show(int client)
{
	char why[32], info[8], title[32];
	ThemeChoose_Why(why, sizeof(why));
	Menu menu = new Menu(Menu_OnTheme);
	Titan_MenuTitle(menu, "Map themes\nOn now: %s\n(%s)", g_sThemeTitles[Theme_Current()], why);
	for (int i = 1; i <= THEME_CHOICES; i++)
	{
		int choice = i % THEME_CHOICES; // the map's own look last
		IntToString(choice, info, sizeof(info));
		Theme_ChoiceTitle(choice, title, sizeof(title));
		menu.AddItem(info, title);
	}
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_OnTheme(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char info[8];
		menu.GetItem(item, info, sizeof(info));
		ThemeMenu_ShowWhere(client, StringToInt(info));
	}
	return 0;
}

/** For how long. The first part of each item's info is the choice, the second where it goes ("p" = only for me). */
static void ThemeMenu_ShowWhere(int client, int choice)
{
	char title[32];
	Theme_ChoiceTitle(choice, title, sizeof(title));
	bool own = choice == view_as<int>(Theme_None);
	Menu menu = new Menu(Menu_OnThemeWhere);
	Titan_MenuTitle(menu, "Map themes -> %s", title);
	ThemeMenu_AddWhere(menu, choice, view_as<int>(ThemeWhere_Now), "This map now");
	ThemeMenu_AddWhere(menu, choice, view_as<int>(ThemeWhere_Always), "This map always");
	ThemeMenu_AddWhere(menu, choice, view_as<int>(ThemeWhere_Every), own ? "Every map: forget all saved" : "Every map until I turn it off");
	if (!own && choice != THEME_RANDOM)
	{
		ThemeMenu_AddWhere(menu, choice, -1, "Show it only to me (20 s)");
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

static void ThemeMenu_AddWhere(Menu menu, int choice, int where, const char[] text)
{
	char info[16];
	Format(info, sizeof(info), "%d %d", choice, where);
	menu.AddItem(info, text);
}

public int Menu_OnThemeWhere(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		ThemeMenu_Show(client);
	}
	else if (action == MenuAction_Select)
	{
		char info[16], parts[2][8];
		menu.GetItem(item, info, sizeof(info));
		ExplodeString(info, " ", parts, sizeof(parts), sizeof(parts[]));
		int choice = StringToInt(parts[0]);
		int where = StringToInt(parts[1]);
		if (where == -1)
		{
			ThemeMenu_Preview(client, view_as<ThemeId>(choice));
			ThemeMenu_ShowWhere(client, choice);
			return 0;
		}
		ThemeMenu_PreviewEnd();
		ThemeChoose_Pick(client, choice, view_as<ThemeWhere>(where));
		ThemeMenu_Show(client);
	}
	return 0;
}

/** Shows one admin a theme, for THEME_PREVIEW_TIME. */
static void ThemeMenu_Preview(int client, ThemeId theme)
{
	int other = Fog_PreviewClient();
	if (other != 0 && other != client)
	{
		Seasonal_Reply(client, "Another admin is looking at a theme. Try again in %d seconds.", RoundToCeil(THEME_PREVIEW_TIME));
		return;
	}
	ThemeMenu_PreviewEnd();
	Fog_Preview(client, theme);
	Theme_SkyTo(client, theme);
	ThemeColor_Preview(client, theme);
	s_hPreview = CreateTimer(THEME_PREVIEW_TIME, Timer_ThemePreview, _, TIMER_FLAG_NO_MAPCHANGE);
	Seasonal_Reply(client, "Only you see %s for %d seconds: its sky, its colours%s. Its light and its weather come when you choose it.", g_sThemeTitles[theme],
		RoundToCeil(THEME_PREVIEW_TIME), g_bSnowSetting[client] ? " and its fog, if it has one" : " (you have snow and fog off, see !snow)");
}

public Action Timer_ThemePreview(Handle timer)
{
	s_hPreview = null;
	ThemeMenu_PreviewEnd();
	return Plugin_Stop;
}

/** The admin who looks at a theme alone sees what everyone sees again. */
void ThemeMenu_PreviewEnd()
{
	delete s_hPreview;
	ThemeColor_PreviewEnd();
	int client = Fog_PreviewClient();
	if (client == 0)
	{
		return;
	}
	Fog_PreviewEnd();
	if (Seasonal_IsHuman(client))
	{
		Theme_SkyTo(client, Theme_Current());
	}
}

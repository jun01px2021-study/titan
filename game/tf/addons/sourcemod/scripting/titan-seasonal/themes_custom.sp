// titan-seasonal: "Customize" of !themes (titantf/titan#1857): an admin puts a look of
// their own together. The sky, the light, the colours, the fog and each kind of weather
// are chosen one by one, any with any other. Only they see it while they do; then it goes
// on this map, or it is saved as a preset for every server (themes_presets.sp).
// The fog and weather pages are in themes_custom_air.sp.

ThemeLook g_ThemeDraft[MAXPLAYERS + 1];       // the mix each admin makes
static bool s_bDraft[MAXPLAYERS + 1];         // they have one
static char s_sDraftOf[MAXPLAYERS + 1][16];   // the preset it changes, "" = none

void ThemeCustom_OnClientDisconnect(int client)
{
	s_bDraft[client] = false;
	s_sDraftOf[client][0] = '\0';
}

/** The page with everything: goes on with the mix they were making, else starts with the look of this map. */
void ThemeCustom_Show(int client)
{
	if (!s_bDraft[client])
	{
		ThemeCustom_From(client, Theme_Current());
		return;
	}
	ThemeCustom_Preview(client, true);
	ThemeCustom_Main(client, 0);
}

/** Starts with a copy of a theme or a preset. */
void ThemeCustom_From(int client, ThemeId theme)
{
	ThemeLook look;
	Look_Of(theme, look);
	s_sDraftOf[client][0] = '\0';
	if (view_as<int>(theme) >= THEME_PRESET)
	{
		strcopy(s_sDraftOf[client], sizeof(s_sDraftOf[]), look.name);
	}
	strcopy(look.name, sizeof(ThemeLook::name), THEME_MIX_NAME);
	strcopy(look.title, sizeof(ThemeLook::title), "Custom mix");
	Look_Clamp(look);
	Look_Copy(g_ThemeDraft[client], look);
	s_bDraft[client] = true;
	ThemeCustom_Preview(client, true);
	ThemeCustom_Main(client, 0);
}

/** They are making a mix. */
bool ThemeCustom_Has(int client)
{
	return s_bDraft[client];
}

/** The mix they are making. */
void ThemeCustom_Look(int client, ThemeLook look)
{
	Look_Copy(look, g_ThemeDraft[client]);
}

/** Their mix was saved as this preset, so the next changes are to that one. */
void ThemeCustom_SavedAs(int client, const char[] name)
{
	strcopy(s_sDraftOf[client], sizeof(s_sDraftOf[]), name);
}

/** Shows them their mix as it is now, for a minute from the last change. */
void ThemeCustom_Preview(int client, bool tell)
{
	int other = Fog_PreviewClient();
	if (other == 0 || other == client)
	{
		Look_Put(THEME_DRAFT, g_ThemeDraft[client]); // another admin's preview has the draft's place
	}
	ThemeMenu_Preview(client, THEME_DRAFT, THEME_PREVIEW_LONG, tell);
}

static void ThemeCustom_Main(int client, int first)
{
	char line[96], text[48];
	Menu menu = new Menu(Menu_OnCustom);
	if (s_sDraftOf[client][0] != '\0')
	{
		int preset = Look_PresetSlot(s_sDraftOf[client]);
		Theme_ChoiceTitle(preset == -1 ? THEME_UNSET : preset, text, sizeof(text));
		Titan_MenuTitle(menu, "Customize\nMade from: %s", text);
	}
	else
	{
		Titan_MenuTitle(menu, "Customize\nOnly you see it for now");
	}
	int sky = Look_Sky(g_ThemeDraft[client].sky);
	Format(line, sizeof(line), "Sky: %s", g_sSkyTitles[sky == -1 ? 0 : sky]);
	menu.AddItem("sky", line);
	Format(line, sizeof(line), "Light: %s", g_sLookLights[g_ThemeDraft[client].light - THEME_LIGHT_LOW]);
	menu.AddItem("light", line);
	int colors = Look_Color(g_ThemeDraft[client].colors);
	Format(line, sizeof(line), "Colours: %s", g_sLookColorTitles[colors == -1 ? 0 : colors]);
	if (colors > 0)
	{
		Format(line, sizeof(line), "%s, %d%%", line, g_ThemeDraft[client].strength);
	}
	menu.AddItem("colors", line);
	ThemeCustom_FogText(client, text, sizeof(text));
	Format(line, sizeof(line), "Fog: %s", text);
	menu.AddItem("fog", line);
	int count = 0;
	for (int i = 0; i < THEME_AIRS; i++)
	{
		count += g_ThemeDraft[client].air[i] > 0 ? 1 : 0;
	}
	strcopy(line, sizeof(line), "Weather: none");
	if (count > 0)
	{
		Format(line, sizeof(line), "Weather: %d on", count);
	}
	menu.AddItem("air", line);
	menu.AddItem("use", "Use it on this map now");
	menu.AddItem("save", "Save as a preset");
	menu.AddItem("show", "Show it only to me again (60 s)");
	menu.AddItem("new", "Start over with this map's look");
	menu.ExitBackButton = true;
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

static void ThemeCustom_FogText(int client, char[] text, int maxlen)
{
	int percent = RoundToNearest(g_ThemeDraft[client].fogDensity * 100.0);
	if (percent == 0)
	{
		strcopy(text, maxlen, "off");
		return;
	}
	Format(text, maxlen, "%d%%, %s", percent, g_sLookFarTitles[Look_FarStep(g_ThemeDraft[client].fogEnd)]);
}

public int Menu_OnCustom(Menu menu, MenuAction action, int client, int item)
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
		char info[16];
		menu.GetItem(item, info, sizeof(info));
		if (!s_bDraft[client])
		{
			ThemeCustom_Show(client);
		}
		else if (StrEqual(info, "sky"))
		{
			ThemeCustom_Groups(client);
		}
		else if (StrEqual(info, "light"))
		{
			ThemeCustom_Light(client, 0);
		}
		else if (StrEqual(info, "colors"))
		{
			ThemeCustom_Colors(client, 0);
		}
		else if (StrEqual(info, "fog"))
		{
			ThemeCustom_Fog(client);
		}
		else if (StrEqual(info, "air"))
		{
			ThemeCustom_Air(client);
		}
		else if (StrEqual(info, "use"))
		{
			ThemeMenu_PreviewEnd();
			Look_Put(THEME_MIX, g_ThemeDraft[client]);
			ThemeChoose_Pick(client, view_as<int>(THEME_MIX), ThemeWhere_Now);
			ThemeCustom_Main(client, 0);
		}
		else if (StrEqual(info, "save"))
		{
			ThemeCustom_Save(client);
		}
		else if (StrEqual(info, "show"))
		{
			ThemeCustom_Preview(client, true);
			ThemeCustom_Main(client, GetMenuSelectionPosition());
		}
		else
		{
			ThemeCustom_From(client, Theme_Current());
		}
	}
	return 0;
}

/** Back to the page with everything, for each of the pages below it. */
bool ThemeCustom_Leaves(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		ThemeCustom_Show(client);
	}
	else if (action == MenuAction_Select)
	{
		if (s_bDraft[client])
		{
			return false;
		}
		ThemeCustom_Show(client);
	}
	return true;
}

// ---- the sky ---------------------------------------------------------------------

static void ThemeCustom_Groups(int client)
{
	int sky = Look_Sky(g_ThemeDraft[client].sky);
	char info[8], line[64];
	Menu menu = new Menu(Menu_OnCustomGroup);
	Titan_MenuTitle(menu, "Customize -> Sky\n%s", g_sSkyTitles[sky == -1 ? 0 : sky]);
	menu.AddItem("0", g_sSkyTitles[0]);
	for (int i = 1; i < sizeof(g_sSkyGroups); i++)
	{
		int count = 0;
		for (int j = 0; j < sizeof(g_iSkyGroup); j++)
		{
			count += g_iSkyGroup[j] == i ? 1 : 0;
		}
		IntToString(i, info, sizeof(info));
		Format(line, sizeof(line), "%s (%d)", g_sSkyGroups[i], count);
		menu.AddItem(info, line);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_OnCustomGroup(Menu menu, MenuAction action, int client, int item)
{
	if (ThemeCustom_Leaves(menu, action, client, item))
	{
		return 0;
	}
	char info[8];
	menu.GetItem(item, info, sizeof(info));
	int group = StringToInt(info);
	if (group == 0)
	{
		ThemeCustom_SetSky(client, 0);
		ThemeCustom_Groups(client);
		return 0;
	}
	ThemeCustom_Skies(client, group, 0);
	return 0;
}

static void ThemeCustom_SetSky(int client, int sky)
{
	strcopy(g_ThemeDraft[client].sky, sizeof(ThemeLook::sky), g_sSkyNames[sky]);
	ThemeCustom_Preview(client, false);
}

static void ThemeCustom_Skies(int client, int group, int first)
{
	char info[8], line[64];
	int chosen = Look_Sky(g_ThemeDraft[client].sky);
	Menu menu = new Menu(Menu_OnCustomSky);
	Titan_MenuTitle(menu, "Customize -> Sky -> %s", g_sSkyGroups[group]);
	for (int i = 0; i < sizeof(g_iSkyGroup); i++)
	{
		if (g_iSkyGroup[i] == group)
		{
			IntToString(i, info, sizeof(info));
			ThemeCustom_Line(line, sizeof(line), i == chosen, g_sSkyTitles[i]);
			menu.AddItem(info, line);
		}
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

/** One of a list, marked when it is the one they have. */
void ThemeCustom_Line(char[] line, int maxlen, bool chosen, const char[] title)
{
	Format(line, maxlen, "%s%s", chosen ? "> " : "", title);
}

public int Menu_OnCustomSky(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_Cancel && item == MenuCancel_ExitBack && s_bDraft[client])
	{
		ThemeCustom_Groups(client);
		return 0;
	}
	if (ThemeCustom_Leaves(menu, action, client, item))
	{
		return 0;
	}
	char info[8];
	menu.GetItem(item, info, sizeof(info));
	int sky = StringToInt(info);
	ThemeCustom_SetSky(client, sky);
	ThemeCustom_Skies(client, g_iSkyGroup[sky], GetMenuSelectionPosition());
	return 0;
}

// ---- the light -------------------------------------------------------------------

static void ThemeCustom_Light(int client, int first)
{
	char line[64];
	Menu menu = new Menu(Menu_OnCustomLight);
	Titan_MenuTitle(menu, "Customize -> Light\nThe same for everyone, so you\nsee it once it is on the map");
	for (int i = 0; i < sizeof(g_sLookLights); i++)
	{
		ThemeCustom_Line(line, sizeof(line), g_ThemeDraft[client].light == THEME_LIGHT_LOW + i, g_sLookLights[i]);
		menu.AddItem("", line);
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

public int Menu_OnCustomLight(Menu menu, MenuAction action, int client, int item)
{
	if (!ThemeCustom_Leaves(menu, action, client, item))
	{
		g_ThemeDraft[client].light = THEME_LIGHT_LOW + item;
		ThemeCustom_Light(client, GetMenuSelectionPosition());
	}
	return 0;
}

// ---- the colours -----------------------------------------------------------------

static void ThemeCustom_Colors(int client, int first)
{
	char line[64];
	int chosen = Look_Color(g_ThemeDraft[client].colors);
	Menu menu = new Menu(Menu_OnCustomColors);
	Titan_MenuTitle(menu, "Customize -> Colours");
	Format(line, sizeof(line), "Strength: %d%%", g_ThemeDraft[client].strength);
	menu.AddItem("", line, chosen > 0 ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	for (int i = 0; i < sizeof(g_sLookColorTitles); i++)
	{
		ThemeCustom_Line(line, sizeof(line), i == chosen, g_sLookColorTitles[i]);
		menu.AddItem("", line);
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

public int Menu_OnCustomColors(Menu menu, MenuAction action, int client, int item)
{
	if (ThemeCustom_Leaves(menu, action, client, item))
	{
		return 0;
	}
	if (item == 0)
	{
		int step = Look_Nearest(g_ThemeDraft[client].strength, g_iLookStrengths, sizeof(g_iLookStrengths));
		g_ThemeDraft[client].strength = g_iLookStrengths[(step + 1) % sizeof(g_iLookStrengths)];
	}
	else
	{
		strcopy(g_ThemeDraft[client].colors, sizeof(ThemeLook::colors), g_sLookColors[item - 1]);
	}
	ThemeCustom_Preview(client, false);
	ThemeCustom_Colors(client, GetMenuSelectionPosition());
	return 0;
}

// ---- saving ----------------------------------------------------------------------

/** A mix made from a preset can change that one or be a new one. */
static void ThemeCustom_Save(int client)
{
	int preset = s_sDraftOf[client][0] == '\0' ? -1 : Look_PresetSlot(s_sDraftOf[client]);
	if (preset == -1)
	{
		ThemePresets_AskName(client, ThemePost_New, "");
		return;
	}
	char line[64], title[32];
	Theme_ChoiceTitle(preset, title, sizeof(title));
	Menu menu = new Menu(Menu_OnCustomSave);
	Titan_MenuTitle(menu, "Customize -> Save");
	Format(line, sizeof(line), "Change %s", title);
	menu.AddItem("change", line);
	menu.AddItem("new", "Save as a new preset");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_OnCustomSave(Menu menu, MenuAction action, int client, int item)
{
	if (ThemeCustom_Leaves(menu, action, client, item))
	{
		return 0;
	}
	if (item == 0)
	{
		ThemePresets_Send(client, ThemePost_Change, s_sDraftOf[client], "");
	}
	else
	{
		ThemePresets_AskName(client, ThemePost_New, "");
	}
	return 0;
}

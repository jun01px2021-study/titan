// titan-players: the level HUD position in !settings -> Hud (#120). The rows
// `levelHudX` and `levelHudY` (percent of the screen) open one menu that moves
// the level HUD by a step or puts it back. titan-hud moves it at once
// (TitanHud_SetLevelPlace); the settings are saved like the others.

// What one press moves the level HUD by, in percent of the screen.
static const int g_iPlaceSteps[] = { 1, 5, 10 };

bool Settings_IsPlace(const char[] key)
{
	return StrEqual(key, "levelHudX") || StrEqual(key, "levelHudY");
}

/** The position menu: `page` and its row `first` to go back to, `step` a row of g_iPlaceSteps. */
void Settings_ShowPlace(int client, int page, int first, int step)
{
	int defX = TitanSettings_Find("levelHudX");
	int defY = TitanSettings_Find("levelHudY");
	if (defX == -1 || defY == -1)
	{
		Settings_ShowPage(client, page, first);
		return;
	}
	int x = Settings_Value(client, defX);
	int y = Settings_Value(client, defY);
	Menu menu = new Menu(Menu_SettingsPlace, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "Settings -> Hud -> Level Hud Position\n \nLeft %d%%, Top %d%%\n \n", x, y);
	menu.AddItem("x-", "Move Left", x > g_TitanSettings[defX].min ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	menu.AddItem("x+", "Move Right", x < g_TitanSettings[defX].max ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	menu.AddItem("y-", "Move Up", y > g_TitanSettings[defY].min ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	menu.AddItem("y+", "Move Down", y < g_TitanSettings[defY].max ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	char text[32];
	Format(text, sizeof(text), "[%d%%] Step", g_iPlaceSteps[step]);
	menu.AddItem("step", text);
	bool moved = x != g_TitanSettings[defX].fallback || y != g_TitanSettings[defY].fallback;
	menu.AddItem("reset", "Reset to Default", moved ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	menu.ExitBackButton = true;
	PushMenuCell(menu, "page", page);
	PushMenuCell(menu, "first", first);
	PushMenuCell(menu, "step", step);
	menu.Display(client, MENU_TIME_FOREVER);
}

/** One press: "x-", "x+", "y-" or "y+" by `step` within the setting's range, or "reset". */
static void Settings_Place(int client, const char[] action, int step)
{
	int defX = TitanSettings_Find("levelHudX");
	int defY = TitanSettings_Find("levelHudY");
	int x = g_TitanSettings[defX].fallback;
	int y = g_TitanSettings[defY].fallback;
	if (!StrEqual(action, "reset"))
	{
		x = Settings_Value(client, defX);
		y = Settings_Value(client, defY);
		int move = action[1] == '-' ? -step : step;
		if (action[0] == 'x')
		{
			x = Settings_ClampPlace(defX, x + move);
		}
		else
		{
			y = Settings_ClampPlace(defY, y + move);
		}
	}
	g_bChanged[client] = true;
	Setting_Set(client, "levelHudX", x);
	Setting_Set(client, "levelHudY", y);
	// The saved setting reaches titan-hud only with the next flush: show the move now.
	if (GetFeatureStatus(FeatureType_Native, "TitanHud_SetLevelPlace") == FeatureStatus_Available)
	{
		TitanHud_SetLevelPlace(client, x, y);
	}
}

static int Settings_ClampPlace(int def, int value)
{
	if (value < g_TitanSettings[def].min)
	{
		return g_TitanSettings[def].min;
	}
	return value > g_TitanSettings[def].max ? g_TitanSettings[def].max : value;
}

public int Menu_SettingsPlace(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			char info[8];
			menu.GetItem(item, info, sizeof(info));
			int step = MenuCell(menu, "step");
			if (StrEqual(info, "step"))
			{
				step = (step + 1) % sizeof(g_iPlaceSteps);
			}
			else
			{
				Settings_Place(client, info, g_iPlaceSteps[step]);
			}
			Settings_ShowPlace(client, MenuCell(menu, "page"), MenuCell(menu, "first"), step);
		}
		case MenuAction_Cancel:
		{
			if (item == MenuCancel_Exit)
			{
				Settings_Saved(client);
			}
			else if (item == MenuCancel_ExitBack)
			{
				Settings_ShowPage(client, MenuCell(menu, "page"), MenuCell(menu, "first"));
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

/** A page of !settings again, once the change that was made is in. */
public void Frame_ShowSettingsPage(DataPack pack)
{
	pack.Reset();
	int client = GetClientOfUserId(pack.ReadCell());
	int page = pack.ReadCell();
	int first = pack.ReadCell();
	delete pack;
	if (client != 0)
	{
		Settings_ShowPage(client, page, first);
	}
}

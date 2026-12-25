// titan-plus: Titan+ target HUD colour (legacy titan/hud.sp
// Command_TargetHudColor, §16 rows 211–212). Stored as
// `gameSettings.targetHudColor` through `plus.set {field:"hudColor"}`;
// titan-hud reads `plus.targetHudColor` to draw the level and target HUDs.
// RRGGBB is opaque; RRGGBBAA also sets the target HUD's opacity (#106).
// `!hudstatus` (#372) picks what stands after the level there: the worn title or
// one of the texts of the shared settings list (<titan/settings>), which says
// who may use each. `!hudstatus <value>` sets it at once, for the !settings menu.

void HudColor_Init()
{
	RegConsoleCmd("sm_th", Command_TargetHudColor, "Set your Titan+ target HUD colour: sm_hudcolor <hex or reset>");
	RegConsoleCmd("sm_targethud", Command_TargetHudColor, "Set your Titan+ target HUD colour: sm_hudcolor <hex or reset>");
	RegConsoleCmd("sm_hudcolor", Command_TargetHudColor, "Set your Titan+ target HUD colour: sm_hudcolor <hex or reset>");
	RegConsoleCmd("sm_hudstatus", Command_TargetHudStatus, "Pick your Titan+ target HUD status");
}

public Action Command_TargetHudColor(int client, int args)
{
	Color_Command(client, PlusColor_Hud);
	return Plugin_Handled;
}

/** `hex` is checked by the caller (Color_Read); "" is the default colour. */
void HudColor_Set(int client, const char[] hex)
{
	if (!Plus_SetString(client, "hudColor", hex, "targetHudColor"))
	{
		Plus_Reply(client, "Your target hud color could not be saved right now.");
		return;
	}
	strcopy(g_Plus[client].hudColor, sizeof(PlusState::hudColor), hex);
	Plus_Reply(client, "Your target hud color has been updated.");
}

static int HudStatus_Current(int client)
{
	int value;
	return TitanAPI_GetInt(client, "plus.targetHudStatus", value) ? value : 0;
}

public Action Command_TargetHudStatus(int client, int args)
{
	if (!Plus_Require(client))
	{
		return Plugin_Handled;
	}
	int def = TitanSettings_Find("targetHudStatus");
	int value;
	if (def == -1 || !TitanAPI_GetInt(client, "plus.targetHudStatus", value))
	{
		// This plugin is newer than the website: the pick would be lost.
		Plus_Reply(client, "Your target hud status cannot be changed right now.");
		return Plugin_Handled;
	}
	if (args > 0 && GetCmdArgIntEx(1, value))
	{
		HudStatus_Set(client, def, value);
		return Plugin_Handled;
	}
	HudStatus_Menu(client, def, 0);
	return Plugin_Handled;
}

/** The texts the player may use, the shown one ticked; it stays open after a pick. */
static void HudStatus_Menu(int client, int def, int position)
{
	int current = HudStatus_Current(client);
	Menu menu = new Menu(Menu_TargetHudStatus);
	Titan_MenuTitle(menu, "Target Hud Status\nShown after your level");
	char id[8], label[64];
	int first = g_TitanSettings[def].firstOption;
	for (int row = first; row < first + g_TitanSettings[def].optionCount; row++)
	{
		if (!TitanSettings_MayPick(client, row))
		{
			continue;
		}
		bool selected = g_TitanSettingOptions[row].value == current;
		IntToString(g_TitanSettingOptions[row].value, id, sizeof(id));
		Format(label, sizeof(label), "%s%s", g_TitanSettingOptions[row].label, selected ? " ✓" : "");
		menu.AddItem(id, label, selected ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	}
	menu.DisplayAt(client, position, MENU_TIME_FOREVER);
}

public int Menu_TargetHudStatus(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char id[8];
		menu.GetItem(item, id, sizeof(id));
		int def = TitanSettings_Find("targetHudStatus");
		HudStatus_Set(client, def, StringToInt(id));
		HudStatus_Menu(client, def, menu.Selection);
	}
	return 0;
}

static void HudStatus_Set(int client, int def, int value)
{
	int row = TitanSettings_OptionRow(def, value);
	if (row == -1 || !TitanSettings_MayPick(client, row))
	{
		Plus_Reply(client, "You cannot use this target hud status.");
		return;
	}
	if (!Plus_SetInt(client, "hudStatus", value, "targetHudStatus"))
	{
		Plus_Reply(client, "Your target hud status could not be saved right now.");
		return;
	}
	if (value == 0)
	{
		Plus_Reply(client, "Your target hud shows your title again.");
		return;
	}
	Plus_Reply(client, "Your target hud status is now %s.", g_TitanSettingOptions[row].label);
}

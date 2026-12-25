// titan-plus: rainbow chat colours (titantf/titan#168). `!chatrainbow tag`,
// `name` or `message` switches the rainbow of that part of the player's chat
// lines, `!chatrainbow on` and `off` all three; `!chatrainbow` alone says what
// is on. The same three switches are on the website (Titan+ settings).
// titan-chat reads `plus.chatRainbowTag`, `chatRainbowName` and
// `chatRainbowMessage` and paints the lines (titan-chat/rainbow-pure.sp).

/** What the player types, the `plus.set` field and the `plus` key of each part. */
static const char g_sRainbowParts[RAINBOW_PARTS][] = { "tag", "name", "message" };
static const char g_sRainbowFields[RAINBOW_PARTS][] = { "rainbowTag", "rainbowName", "rainbowMessage" };
static const char g_sRainbowKeys[RAINBOW_PARTS][] = { "chatRainbowTag", "chatRainbowName", "chatRainbowMessage" };

void Rainbow_Init()
{
	RegConsoleCmd("sm_chatrainbow", Command_ChatRainbow, "Rainbow colours for your chat tag, name or message");
}

/** The three switches from the `plus` section. */
void Rainbow_Load(int client)
{
	char path[48];
	for (int i = 0; i < RAINBOW_PARTS; i++)
	{
		bool on = false;
		Format(path, sizeof(path), "plus.%s", g_sRainbowKeys[i]);
		TitanAPI_GetBool(client, path, on);
		g_Plus[client].rainbow[i] = on;
	}
}

static bool Rainbow_Set(int client, int part, bool on)
{
	if (g_Plus[client].rainbow[part] == on)
	{
		return true;
	}
	if (!Plus_SetInt(client, g_sRainbowFields[part], on ? 1 : 0, g_sRainbowKeys[part]))
	{
		Plus_Reply(client, "Your chat colors could not be saved right now.");
		return false;
	}
	g_Plus[client].rainbow[part] = on;
	return true;
}

/** "Rainbow chat: tag on, name off, message on." */
static void Rainbow_ReplyState(int client)
{
	Plus_Reply(client, "Rainbow chat: tag %s, name %s, message %s.", g_Plus[client].rainbow[0] ? "on" : "off",
		g_Plus[client].rainbow[1] ? "on" : "off", g_Plus[client].rainbow[2] ? "on" : "off");
}

/** The value of the row in !plus: "on", "off" or "1 of 3 on". */
void Rainbow_Summary(int client, char[] out, int maxlen)
{
	int on = 0;
	for (int i = 0; i < RAINBOW_PARTS; i++)
	{
		on += g_Plus[client].rainbow[i] ? 1 : 0;
	}
	if (on == 0 || on == RAINBOW_PARTS)
	{
		strcopy(out, maxlen, on == 0 ? "off" : "on");
		return;
	}
	FormatEx(out, maxlen, "%d of %d on", on, RAINBOW_PARTS);
}

/** The three switches as rows; a press flips one and the menu stays. Back is !plus. */
void Rainbow_Menu(int client)
{
	if (!Plus_Require(client))
	{
		return;
	}
	Menu menu = new Menu(Menu_Rainbow);
	Titan_MenuTitle(menu, "Titan+ -> Rainbow chat");
	char id[4], label[32];
	for (int i = 0; i < RAINBOW_PARTS; i++)
	{
		IntToString(i, id, sizeof(id));
		FormatEx(label, sizeof(label), "Chat %s: %s", g_sRainbowParts[i], g_Plus[client].rainbow[i] ? "on" : "off");
		menu.AddItem(id, label);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_Rainbow(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		PlusMenu_Back(client);
	}
	else if (action == MenuAction_Select && Plus_Require(client)) // Titan+ may have ended
	{
		char id[4];
		menu.GetItem(item, id, sizeof(id));
		int part = StringToInt(id);
		Rainbow_Set(client, part, !g_Plus[client].rainbow[part]);
		Rainbow_Menu(client);
	}
	return 0;
}

public Action Command_ChatRainbow(int client, int args)
{
	if (!Plus_Require(client))
	{
		return Plugin_Handled;
	}
	char typed[16];
	GetCmdArg(1, typed, sizeof(typed));
	bool on = StrEqual(typed, "on", false);
	if (on || StrEqual(typed, "off", false))
	{
		for (int i = 0; i < RAINBOW_PARTS; i++)
		{
			if (!Rainbow_Set(client, i, on))
			{
				return Plugin_Handled;
			}
		}
		Rainbow_ReplyState(client);
		return Plugin_Handled;
	}
	for (int i = 0; i < RAINBOW_PARTS; i++)
	{
		if (StrEqual(typed, g_sRainbowParts[i], false))
		{
			if (Rainbow_Set(client, i, !g_Plus[client].rainbow[i]))
			{
				Rainbow_ReplyState(client);
			}
			return Plugin_Handled;
		}
	}
	Rainbow_ReplyState(client);
	Plus_Reply(client, "Usage: !chatrainbow <tag|name|message|on|off>");
	return Plugin_Handled;
}

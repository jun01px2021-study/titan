// farm-perks.sh adds this to its copy of achievement_strange/farm_menu.sp. SourceMod shows no menu to a bot, so the
// menus of `!farmshop` are written to the log instead, and `farm_pick <id>` picks one of the items that are shown.

static MenuHandler s_fnNew;
static MenuHandler s_fnShown;
static Menu s_hShown;

Menu Test_Menu(MenuHandler handler)
{
	s_fnNew = handler;
	return new Menu(handler);
}

void Test_Show(Menu menu, int client)
{
	s_hShown = menu;
	s_fnShown = s_fnNew;
	char title[256], id[16], text[64], items[512];
	menu.GetTitle(title, sizeof(title));
	ReplaceString(title, sizeof(title), "\n", " / ");
	for (int i = 0; i < menu.ItemCount; i++)
	{
		int style;
		menu.GetItem(i, id, sizeof(id), style, text, sizeof(text));
		Format(items, sizeof(items), "%s [%s] %s", items, id, text);
	}
	LogMessage("FP menu for %N: %s:%s", client, title, items);
}

/** What `!farmspot` says in chat goes to the log too. */
void Test_Chat(int client, const char[] format, any ...)
{
	char text[192];
	VFormat(text, sizeof(text), format, 3);
	LogMessage("FP chat for %N: %s", client, text);
	Titan_PrintToChat(client, "%s", text);
}

void Test_Commands()
{
	RegServerCmd("farm_pick", Command_TestPick);
	RegServerCmd("farm_state", Command_TestState);
}

static int Test_Player()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && !IsFakeClient(i))
		{
			return i;
		}
	}
	return 0;
}

public Action Command_TestPick(int args)
{
	char want[16], id[16];
	GetCmdArg(1, want, sizeof(want));
	Menu menu = s_hShown;
	MenuHandler handler = s_fnShown;
	int client = Test_Player();
	if (menu == null || client == 0)
	{
		LogMessage("FP no menu for %s", want);
		return Plugin_Handled;
	}
	for (int i = 0; i < menu.ItemCount; i++)
	{
		menu.GetItem(i, id, sizeof(id));
		if (StrEqual(id, want))
		{
			s_hShown = null;
			Test_Handle(handler, menu, MenuAction_Select, client, i);
			Test_Handle(handler, menu, MenuAction_End, MenuEnd_Selected, 0);
			return Plugin_Handled;
		}
	}
	LogMessage("FP the menu has no %s", want);
	return Plugin_Handled;
}

static void Test_Handle(MenuHandler handler, Menu menu, MenuAction action, any first, any second)
{
	Call_StartFunction(null, handler);
	Call_PushCell(menu);
	Call_PushCell(action);
	Call_PushCell(first);
	Call_PushCell(second);
	Call_Finish();
}

public Action Command_TestState(int args)
{
	int client = Test_Player();
	if (client == 0)
	{
		LogMessage("FP state: nobody");
		return Plugin_Handled;
	}
	LogMessage("FP state: loaded %d mask %d rate %d works %d left %d gems %d", g_Farm[client].loaded, g_Farm[client].mask,
		g_Farm[client].rate, g_Farm[client].applied, g_iFarmLeft[client][FarmPerk_Rate + 1], g_Farm[client].gems);
	return Plugin_Handled;
}

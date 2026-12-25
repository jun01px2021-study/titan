// titan-mvm: the menu of sm_specialrobot (#1639), also under Test in the admin menu (titan-admin).
// It lists only what works on this map: on MvM maps which class, how many, giants and turning
// living robots; on a normal server (charge-guest.sp) one robot of a class, or a storm of them.
// Each pick runs sm_specialrobot, so rights, limits, answers and log are the command's.

void SpecialMenu_Open(int client)
{
	Menu menu = new Menu(SpecialMenu_OnTier);
	menu.SetTitle("Special robots\nNo XP, drops or progress");
	if (!Mvm_Playing())
	{
		menu.SetTitle("Special robots");
	}
	char info[16];
	for (int tier = CHARGE_NONE + 1; tier < CHARGE_TIERS; tier++)
	{
		strcopy(info, sizeof(info), g_sChargeNames[tier]);
		menu.AddItem(info, g_sChargeNames[tier]);
	}
	if (Mvm_Playing())
	{
		menu.AddItem("random", "Random tier");
	}
	else
	{
		menu.AddItem("storm", "A storm of them");
	}
	menu.AddItem("off", "Send them away");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int SpecialMenu_OnTier(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		FakeClientCommand(client, "sm_admin");
	}
	else if (action == MenuAction_Select)
	{
		char pick[16];
		menu.GetItem(item, pick, sizeof(pick));
		if (StrEqual(pick, "off") || StrEqual(pick, "storm"))
		{
			FakeClientCommand(client, "sm_specialrobot %s", pick);
			SpecialMenu_Open(client);
			return 0;
		}
		SpecialMenu_Class(client, pick);
	}
	return 0;
}

static void SpecialMenu_Class(int client, const char[] tier, int first = 0)
{
	Menu menu = new Menu(SpecialMenu_OnClass);
	menu.SetTitle("Special robots: %s", tier);
	char info[48];
	if (Mvm_Playing())
	{
		FormatEx(info, sizeof(info), "%s @aim", tier);
		menu.AddItem(info, "Turn the robot I look at");
		FormatEx(info, sizeof(info), "%s @blue", tier);
		menu.AddItem(info, "Turn every living robot");
		FormatEx(info, sizeof(info), "%s random", tier);
		menu.AddItem(info, "Bring in: random class");
	}
	else
	{
		menu.AddItem(tier, "Random class");
	}
	for (int class = 1; class < sizeof(g_sChargeClassNames); class++)
	{
		FormatEx(info, sizeof(info), "%s %s", tier, g_sChargeClassNames[class]);
		menu.AddItem(info, g_sChargeClassNames[class]);
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

public int SpecialMenu_OnClass(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		SpecialMenu_Open(client);
	}
	else if (action == MenuAction_Select)
	{
		char pick[48], parts[2][24];
		menu.GetItem(item, pick, sizeof(pick));
		if (Mvm_Playing() && StrContains(pick, "@") == -1)
		{
			SpecialMenu_Count(client, pick);
			return 0;
		}
		FakeClientCommand(client, "sm_specialrobot %s", pick);
		ExplodeString(pick, " ", parts, sizeof(parts), sizeof(parts[]));
		SpecialMenu_Class(client, parts[0], menu.Selection);
	}
	return 0;
}

/** `pick`: "Australium Heavy" or "Australium random". */
static void SpecialMenu_Count(int client, const char[] pick, int first = 0)
{
	static const int counts[] = { 1, 2, 3, 6 };
	Menu menu = new Menu(SpecialMenu_OnCount);
	menu.SetTitle("Special robots: %s", pick);
	char info[64], label[32], parts[2][24];
	ExplodeString(pick, " ", parts, sizeof(parts), sizeof(parts[]));
	int class = Special_Class(parts[1]);
	bool giants = class == 0 || Titan_GiantHealth(class) > 0;
	for (int size = 0; size < (giants ? 2 : 1); size++)
	{
		for (int index = 0; index < sizeof(counts); index++)
		{
			FormatEx(info, sizeof(info), "%s %d%s", pick, counts[index], size == 1 ? " giant" : "");
			FormatEx(label, sizeof(label), "%d%s", counts[index], size == 1 ? " giant" : "");
			menu.AddItem(info, label);
		}
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

public int SpecialMenu_OnCount(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		char pick[64], parts[2][24];
		menu.GetItem(0, pick, sizeof(pick));
		ExplodeString(pick, " ", parts, sizeof(parts), sizeof(parts[]));
		SpecialMenu_Class(client, parts[0]);
	}
	else if (action == MenuAction_Select)
	{
		char pick[64];
		menu.GetItem(item, pick, sizeof(pick));
		FakeClientCommand(client, "sm_specialrobot %s", pick);
		char parts[2][24];
		ExplodeString(pick, " ", parts, sizeof(parts), sizeof(parts[]));
		Format(pick, sizeof(pick), "%s %s", parts[0], parts[1]);
		SpecialMenu_Count(client, pick, menu.Selection);
	}
	return 0;
}

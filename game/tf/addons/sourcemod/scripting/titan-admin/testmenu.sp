// titan-admin: the "Test" section of the admin menu (#1639): special robots (titan-mvm) and
// Team Contracts (titan-missions). Each item opens the menu of its own command, so what
// they list, who may use them and the log are the command's. An item that can do nothing
// on this server or map is not shown.

#define TESTMENU_CATEGORY "titan_test"

/** Called for every new admin menu (strike.sp). */
void TestMenu_Add(TopMenu menu)
{
	TopMenuObject category = menu.FindCategory(TESTMENU_CATEGORY);
	if (category == INVALID_TOPMENUOBJECT)
	{
		category = menu.AddCategory(TESTMENU_CATEGORY, TestMenu_OnCategory, "sm_forcecontract", ADMFLAG_GENERIC);
	}
	if (category == INVALID_TOPMENUOBJECT)
	{
		return;
	}
	menu.AddItem("titan_test_robots", TestMenu_OnRobots, category, "sm_specialrobot", ADMFLAG_GENERIC);
	menu.AddItem("titan_test_contracts", TestMenu_OnContracts, category, "sm_forcecontract", ADMFLAG_GENERIC);
}

public void TestMenu_OnCategory(TopMenu menu, TopMenuAction action, TopMenuObject object, int client, char[] buffer, int maxlen)
{
	if (action == TopMenuAction_DisplayTitle || action == TopMenuAction_DisplayOption)
	{
		strcopy(buffer, maxlen, "Test");
	}
}

public void TestMenu_OnRobots(TopMenu menu, TopMenuAction action, TopMenuObject object, int client, char[] buffer, int maxlen)
{
	if (action == TopMenuAction_DisplayOption)
	{
		strcopy(buffer, maxlen, "Special robots");
	}
	else if (action == TopMenuAction_DrawOption)
	{
		buffer[0] = TestMenu_RobotsHere(client) ? ITEMDRAW_DEFAULT : ITEMDRAW_IGNORE;
	}
	else if (action == TopMenuAction_SelectOption)
	{
		FakeClientCommand(client, "sm_specialrobot menu");
	}
}

/** MvM maps, or a server whose robots visit normal maps for staff who may bring those in (they pay XP). */
static bool TestMenu_RobotsHere(int client)
{
	return GetFeatureStatus(FeatureType_Native, "TitanMvm_SpecialRobotsHere") == FeatureStatus_Available && TitanMvm_SpecialRobotsHere()
		&& (GameRules_GetProp("m_bPlayingMannVsMachine") != 0 || CheckCommandAccess(client, "sm_specialrobot_guest", ADMFLAG_ROOT, true));
}

public void TestMenu_OnContracts(TopMenu menu, TopMenuAction action, TopMenuObject object, int client, char[] buffer, int maxlen)
{
	if (action == TopMenuAction_DisplayOption)
	{
		strcopy(buffer, maxlen, "Team Contracts");
	}
	else if (action == TopMenuAction_DrawOption)
	{
		ConVar on = FindConVar("titan_sidequests");
		buffer[0] = on != null && on.BoolValue && CommandExists("sm_forcecontract") ? ITEMDRAW_DEFAULT : ITEMDRAW_IGNORE;
	}
	else if (action == TopMenuAction_SelectOption)
	{
		FakeClientCommand(client, "sm_forcecontract menu");
	}
}

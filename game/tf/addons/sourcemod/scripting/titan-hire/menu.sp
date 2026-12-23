// titan-hire: `!farmmarket`. A player without a job sees the offers of players
// who are here and can put one up; a player with a question or a job sees that.
// Every deal has a screen with the price, the fee and the rules before the yes.

static const int MENU_PRICES[] = { 5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 300, 500 };
static const int MENU_MINUTES[] = { 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240 };

/** The first screen, or the player's own question or job. */
void Menu_Open(int client)
{
	if (!TitanNoPay_Is())
	{
		Titan_PrintToChat(client, "Players hire each other on the Idle server only. Type %s!hop%s to get there.",
			TITAN_COLOR_GOLD, TITAN_COLOR_DEFAULT);
		return;
	}
	if (!g_Loaded)
	{
		Titan_PrintToChat(client, "The farm market is still loading. Try again in a few seconds.");
		Board_Poll();
		return;
	}
	if (Hire_JobOf(client) != -1)
	{
		Menu_ShowJob(client);
		return;
	}
	int own = Hire_OfferOf(client);
	int others = g_OfferCount - (own == -1 ? 0 : 1);
	char label[64];
	Menu menu = new Menu(Menu_HomeHandler);
	Titan_MenuTitle(menu, "Farm Market\nHire a player to stand still\nwhile you level a weapon.");
	FormatEx(label, sizeof(label), "Offers (%d)", others);
	menu.AddItem("offers", label, others > 0 ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	menu.AddItem("target", "I stand as a target");
	menu.AddItem("hirer", "I need a target");
	if (own != -1)
	{
		menu.AddItem("close", "Take my offer down");
	}
	menu.AddItem("rules", "How it works");
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_HomeHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char info[16];
		menu.GetItem(param, info, sizeof(info));
		if (StrEqual(info, "offers"))
		{
			Menu_ShowOffers(client);
		}
		else if (StrEqual(info, "close"))
		{
			Actions_OfferClose(client);
		}
		else if (StrEqual(info, "rules"))
		{
			Menu_ShowRules(client);
		}
		else
		{
			g_Choice[client].asTarget = StrEqual(info, "target");
			Menu_ShowPrices(client);
		}
	}
	return 0;
}

static void Menu_ShowRules(int client)
{
	Menu menu = new Menu(Menu_BackHandler);
	Titan_MenuTitle(menu, "Farm Market -> How it works\nTitan holds the gems of a job.\nFull minutes worked go to the\ntarget minus %d%%, the rest back.\nThe clock needs both of you here,\non opposite teams, the target in\nplace. If one leaves, there are\n5 minutes to come back.\nGems a target earns are for\nspending here, not to withdraw.", g_FeePercent);
	menu.AddItem("back", "Back");
	menu.Display(client, MENU_TIME_FOREVER);
}

/** A screen with nothing to choose: every way out but closing it goes home. */
public int Menu_BackHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		Menu_Open(client);
	}
	return 0;
}

static void Menu_ShowOffers(int client)
{
	int own = Hire_OfferOf(client);
	char label[96], name[HIRE_NAME_LEN];
	Menu menu = new Menu(Menu_OffersHandler);
	Titan_MenuTitle(menu, "Farm Market -> Offers\nPrices are gems per minute.");
	for (int i = 0; i < g_OfferCount; i++)
	{
		if (i != own)
		{
			TitanMenu_Fit(name, sizeof(name), g_Offers[i].name, 14);
			FormatEx(label, sizeof(label), "%s %s, %d", name, g_Offers[i].standsAsTarget ? "stands" : "hires", g_Offers[i].price);
			menu.AddItem(g_Offers[i].id, label);
		}
	}
	if (menu.ItemCount == 0)
	{
		menu.AddItem("", "No offers right now", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_OffersHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Menu_Open(client);
	}
	else if (action == MenuAction_Select)
	{
		char offerId[HIRE_ID_LEN];
		menu.GetItem(param, offerId, sizeof(offerId));
		Menu_ShowOffer(client, offerId);
	}
	return 0;
}

/** One offer: who, the price and the note, then for how long. */
static void Menu_ShowOffer(int client, const char[] offerId)
{
	int offer = Hire_FindOffer(offerId);
	if (offer == -1)
	{
		Titan_PrintToChat(client, "This offer is gone.");
		Menu_ShowOffers(client);
		return;
	}
	strcopy(g_Choice[client].offerId, HIRE_ID_LEN, offerId);
	strcopy(g_Choice[client].name, HIRE_NAME_LEN, g_Offers[offer].name);
	g_Choice[client].asTarget = !g_Offers[offer].standsAsTarget;
	g_Choice[client].price = g_Offers[offer].price;
	g_Choice[client].minMinutes = g_Offers[offer].minMinutes;
	g_Choice[client].maxMinutes = g_Offers[offer].maxMinutes;
	g_Choice[client].feePercent = g_FeePercent;

	char note[HIRE_NOTE_LEN + 2];
	if (g_Offers[offer].note[0] != '\0')
	{
		FormatEx(note, sizeof(note), "\n%s", g_Offers[offer].note);
	}
	Menu menu = new Menu(Menu_OfferHandler);
	Titan_MenuTitle(menu, "Farm Market -> Offers -> %s\n%s\n%d gems a minute, reputation %d%s\nFor how long?",
		g_Offers[offer].name, g_Offers[offer].standsAsTarget ? "Stands as a target" : "Needs a target",
		g_Offers[offer].price, g_Offers[offer].reputation, note);
	int shortest = g_Offers[offer].minMinutes;
	int longest = g_Offers[offer].maxMinutes;
	Menu_AddTime(menu, shortest);
	for (int i = 0; i < sizeof(MENU_MINUTES); i++)
	{
		if (MENU_MINUTES[i] > shortest && MENU_MINUTES[i] < longest)
		{
			Menu_AddTime(menu, MENU_MINUTES[i]);
		}
	}
	if (longest > shortest)
	{
		Menu_AddTime(menu, longest);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

static void Menu_AddTime(Menu menu, int minutes)
{
	char info[8], label[32];
	IntToString(minutes, info, sizeof(info));
	FormatEx(label, sizeof(label), "%d minutes", minutes);
	menu.AddItem(info, label);
}

/** The number behind a menu item. */
static int Menu_Number(Menu menu, int param)
{
	char info[8];
	menu.GetItem(param, info, sizeof(info));
	return StringToInt(info);
}

public int Menu_OfferHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Menu_ShowOffers(client);
	}
	else if (action == MenuAction_Select)
	{
		g_Choice[client].minutes = Menu_Number(menu, param);
		Menu_ShowConfirm(client);
	}
	return 0;
}

/** Price, fee and rules in a few short lines, the same before every yes. */
static void Menu_Terms(int minutes, int price, int feePercent, bool asTarget, char[] out, int maxlen)
{
	int total = minutes * price;
	int paid = Hire_Payout(minutes, price, feePercent);
	FormatEx(out, maxlen, "%d min at %d gems: %d gems\nFee %d%%: %d, target gets %d\n%s\nOnly full minutes worked are\npaid, the rest goes back.",
		minutes, price, total, feePercent, total - paid, paid,
		asTarget ? "You stand in the enemy spawn." : "Titan holds your gems.");
}

static void Menu_ShowConfirm(int client)
{
	char terms[256];
	Menu_Terms(g_Choice[client].minutes, g_Choice[client].price, g_Choice[client].feePercent, g_Choice[client].asTarget,
		terms, sizeof(terms));
	Menu menu = new Menu(Menu_ConfirmHandler);
	Titan_MenuTitle(menu, "Farm Market -> %s\n%s", g_Choice[client].name, terms);
	menu.AddItem("ask", g_Choice[client].asTarget ? "Offer to stand" : "Ask to hire");
	menu.AddItem("no", "Back to the offers");
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_ConfirmHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		if (param == 0)
		{
			Actions_Ask(client);
		}
		else
		{
			Menu_ShowOffers(client);
		}
	}
	return 0;
}

// ---- an offer of one's own --------------------------------------------------

static void Menu_ShowPrices(int client)
{
	char info[8], label[32];
	Menu menu = new Menu(Menu_PriceHandler);
	Titan_MenuTitle(menu, "Farm Market -> %s\nGems for one minute?\nAny price: titan.tf/hire",
		g_Choice[client].asTarget ? "I stand as a target" : "I need a target");
	for (int i = 0; i < sizeof(MENU_PRICES); i++)
	{
		IntToString(MENU_PRICES[i], info, sizeof(info));
		FormatEx(label, sizeof(label), "%d gems", MENU_PRICES[i]);
		menu.AddItem(info, label);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_PriceHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Menu_Open(client);
	}
	else if (action == MenuAction_Select)
	{
		g_Choice[client].price = Menu_Number(menu, param);
		Menu_ShowTimes(client, false);
	}
	return 0;
}

/** The shortest time first, then the longest from there on. */
static void Menu_ShowTimes(int client, bool longest)
{
	int from = longest ? g_Choice[client].minMinutes : HIRE_MIN_MINUTES;
	MenuHandler handler = Menu_ShortestHandler;
	if (longest)
	{
		handler = Menu_LongestHandler;
	}
	Menu menu = new Menu(handler);
	Titan_MenuTitle(menu, "Farm Market -> Your offer\n%s", longest ? "The longest time?" : "The shortest time?");
	for (int i = 0; i < sizeof(MENU_MINUTES); i++)
	{
		if (MENU_MINUTES[i] >= from && MENU_MINUTES[i] <= HIRE_MAX_MINUTES)
		{
			Menu_AddTime(menu, MENU_MINUTES[i]);
		}
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_ShortestHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Menu_ShowPrices(client);
	}
	else if (action == MenuAction_Select)
	{
		g_Choice[client].minMinutes = Menu_Number(menu, param);
		Menu_ShowTimes(client, true);
	}
	return 0;
}

public int Menu_LongestHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Menu_ShowTimes(client, false);
	}
	else if (action == MenuAction_Select)
	{
		g_Choice[client].maxMinutes = Menu_Number(menu, param);
		Actions_Offer(client);
	}
	return 0;
}

// ---- a question or a job ----------------------------------------------------

/** The player's own question or job; the first screen without one. */
void Menu_ShowJob(int client)
{
	int job = Hire_JobOf(client);
	if (job == -1)
	{
		Menu_Open(client);
		return;
	}
	char steamId[HIRE_STEAM_LEN], text[256];
	Hire_SteamOf(client, steamId, sizeof(steamId));
	bool isTarget = StrEqual(g_Jobs[job].target, steamId);
	bool isAsker = StrEqual(g_Jobs[job].asker, steamId);
	Menu menu = new Menu(Menu_JobHandler);
	if (Hire_IsOpen(job))
	{
		Panel_Text(client, job, text, sizeof(text));
		Titan_MenuTitle(menu, "Farm Market -> Your job\n%s\n%d of %d minutes worked", text, Hire_Minutes(job), g_Jobs[job].minutes);
		Menu_AddAction(menu, "look", job, "Refresh");
		if (isTarget)
		{
			Menu_AddAction(menu, "spot", job, "Go to my spot");
		}
		Menu_AddAction(menu, "stop", job, "End the job");
	}
	else
	{
		char name[HIRE_NAME_LEN];
		Hire_NameOf(job, isTarget, name, sizeof(name));
		Menu_Terms(g_Jobs[job].minutes, g_Jobs[job].price, g_Jobs[job].feePercent, isTarget, text, sizeof(text));
		Titan_MenuTitle(menu, "Farm Market -> %s\n%s\n%d seconds left to answer",
			name, text, Hire_Left(g_Jobs[job].answerIn, g_Jobs[job].at));
		if (isAsker)
		{
			Menu_AddAction(menu, "end", job, "Take my question back");
		}
		else
		{
			Menu_AddAction(menu, "yes", job, isTarget ? "Yes, I stand as the target" : "Yes, hire this player");
			Menu_AddAction(menu, "no", job, "No, thanks");
		}
	}
	menu.Display(client, MENU_TIME_FOREVER);
}

/** An item that remembers its job: another one may be on by the time it is chosen. */
static void Menu_AddAction(Menu menu, const char[] action, int job, const char[] label)
{
	char info[48];
	FormatEx(info, sizeof(info), "%s:%s", action, g_Jobs[job].id);
	menu.AddItem(info, label);
}

public int Menu_JobHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char info[48], parts[2][HIRE_ID_LEN];
		menu.GetItem(param, info, sizeof(info));
		ExplodeString(info, ":", parts, sizeof(parts), sizeof(parts[]));
		if (StrEqual(parts[0], "yes") || StrEqual(parts[0], "no"))
		{
			Actions_Answer(client, parts[1], StrEqual(parts[0], "yes"));
		}
		else if (StrEqual(parts[0], "end"))
		{
			Actions_End(client, parts[1]);
		}
		else if (StrEqual(parts[0], "stop"))
		{
			Menu_ShowStop(client, parts[1]);
		}
		else if (StrEqual(parts[0], "spot"))
		{
			Menu_GoToSpot(client, parts[1]);
		}
		else
		{
			Menu_ShowJob(client);
		}
	}
	return 0;
}

static void Menu_GoToSpot(int client, const char[] jobId)
{
	int job = Hire_FindJob(jobId);
	if (job == -1)
	{
		return;
	}
	int hirer, target;
	Board_Players(job, hirer, target);
	if (target == client && !Clock_Place(job, hirer, target))
	{
		Titan_PrintToChat(client, "You are there already, or it does not work right now. %s!afk%s puts you in the enemy spawn too.",
			TITAN_COLOR_GOLD, TITAN_COLOR_DEFAULT);
	}
	Menu_ShowJob(client);
}

/** Ending early: both the split and the way back. */
static void Menu_ShowStop(int client, const char[] jobId)
{
	int job = Hire_FindJob(jobId);
	if (job == -1)
	{
		Titan_PrintToChat(client, "This job is over already.");
		return;
	}
	int minutes = Hire_Minutes(job);
	Menu menu = new Menu(Menu_JobHandler);
	Titan_MenuTitle(menu, "Farm Market -> End the job\n%d full minutes were worked.\nThe target gets %d gems,\n%d gems go back to the hirer.",
		minutes, Hire_Payout(minutes, g_Jobs[job].price, g_Jobs[job].feePercent),
		g_Jobs[job].total - minutes * g_Jobs[job].price);
	Menu_AddAction(menu, "end", job, "End it now");
	Menu_AddAction(menu, "look", job, "Go on");
	menu.Display(client, MENU_TIME_FOREVER);
}

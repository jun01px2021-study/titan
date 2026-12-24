// titan-contracts: "!contracts <text>" (titantf/titan#1915): the contracts the
// player holds and the open offers (market and side contracts) whose name or
// author fits what they typed. The rows come from memory like the other views
// (offers_list.sp). One hit opens its page, several show a list with only
// those, none says so and opens the menu. Back from a page opened from that
// list returns to it.

/** What the player typed, "" while they look at the normal menus. */
static char s_sTyped[MAXPLAYERS + 1][TITAN_SEARCH_LEN];
/** The command was typed just now: one hit opens at once. */
static bool s_bTyped[MAXPLAYERS + 1];

void Search_Reset(int client)
{
	s_sTyped[client][0] = '\0';
	s_bTyped[client] = false;
}

void Search_Open(int client, const char[] typed)
{
	if (!ConTracker_Ready(client))
	{
		return;
	}
	strcopy(s_sTyped[client], sizeof(s_sTyped[]), typed);
	TitanAPI_SanitizeRemoteText(s_sTyped[client], sizeof(s_sTyped[]));
	s_bTyped[client] = true;
	Offers_Open(client, CONTRACT_VIEW_SEARCH, "Loading contracts", GetEngineTime());
}

/** Back to the hits; false when the player did not come from a search. */
bool Search_Back(int client)
{
	if (s_sTyped[client][0] == '\0')
	{
		return false;
	}
	Offers_Open(client, CONTRACT_VIEW_SEARCH, "Loading contracts", GetEngineTime());
	return true;
}

/** The hits as a menu. quiet: a background redraw of the open menu (no sound, opens nothing). */
void Search_Draw(int client, bool quiet)
{
	bool typedNow = s_bTyped[client];
	s_bTyped[client] = false;
	char typed[TITAN_SEARCH_LEN], text[128], info[40];
	strcopy(typed, sizeof(typed), s_sTyped[client]);
	Menu menu = new Menu(Search_Handler, CONTRACT_MENU_ACTIONS);
	Search_Fill(client, typed, menu);
	if (menu.ItemCount == 0 && TitanSearch_Singular(typed))
	{
		Search_Fill(client, typed, menu);
	}
	int hits = menu.ItemCount;
	if (typedNow && hits <= 1)
	{
		if (hits == 1)
		{
			menu.GetItem(0, info, sizeof(info));
		}
		delete menu;
		if (hits == 0)
		{
			Titan_PrintToChat(client, "No contract like \"%s\" is yours or on offer. These are all contracts.", s_sTyped[client]);
			ConTracker_Open(client);
			return;
		}
		Search_Reset(client);
		Search_OpenRow(client, info);
		return;
	}
	if (!quiet)
	{
		EmitSoundToClient(client, SND_CYOA_OPEN);
	}
	TitanMenu_Fit(text, sizeof(text), s_sTyped[client], 18);
	Format(text, sizeof(text), "Contracts -> %s", text);
	FormatEx(info, sizeof(info), "%d contract%s", hits, hits == 1 ? "" : "s");
	TitanMenu_SetTitle(menu, text, info);
	if (hits == 0)
	{
		menu.AddItem("", "None open any more.", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	if (menu.DisplayAt(client, Contracts_FirstRow(client, CONTRACT_VIEW_SEARCH, menu), MENU_TIME_FOREVER))
	{
		Offers_Shown(client, menu, CONTRACT_VIEW_SEARCH);
	}
}

/** Add the contracts that fit `typed`, those with it at the start of a word first. */
static void Search_Fill(int client, const char[] typed, Menu menu)
{
	ArrayList infos = new ArrayList(ByteCountToCells(40)); // the other hits, added last
	ArrayList lines = new ArrayList(ByteCountToCells(128));
	char text[192], name[96], author[64], line[128], info[40];
	int order[CONTRACT_HELD_MAX];
	int held = Places_Order(client, order);
	for (int i = 0; i < held; i++)
	{
		int n = order[i];
		strcopy(author, sizeof(author), "Side"); // these show no author
		if (!ConTracker_IsSide(client, n))
		{
			strcopy(author, sizeof(author), g_Contract[client][n].author);
		}
		FormatEx(text, sizeof(text), "%s|%s", g_Contract[client][n].name, author);
		TitanMenu_Fit(name, sizeof(name), g_Contract[client][n].name, TITAN_MENU_WIDTH - 7);
		FormatEx(line, sizeof(line), "Yours: %s", name);
		FormatEx(info, sizeof(info), "%s%s", CONTRACT_RUN_ITEM, g_Contract[client][n].runId);
		Search_Add(menu, infos, lines, TitanSearch_Fit(text, typed), info, line);
	}
	JSONArray offers = Offers_Memory();
	for (int i = 0; offers != null && i < offers.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(offers.Get(i));
		if (row == null)
		{
			continue;
		}
		row.GetString("contractId", info, sizeof(info));
		row.GetString("name", name, sizeof(name));
		strcopy(author, sizeof(author), "Side");
		if (!Offers_IsSide(row))
		{
			row.GetString("author", author, sizeof(author));
		}
		FormatEx(text, sizeof(text), "%s|%s", name, author);
		TitanAPI_SanitizeRemoteText(text, sizeof(text));
		int fit = TitanSearch_Fit(text, typed);
		// One the player holds is in the list already.
		if (fit != TitanFit_None && !Places_Holds(client, info))
		{
			Format_OfferLine(row, line, sizeof(line));
			Search_Add(menu, infos, lines, fit, info, line);
		}
		delete row;
	}
	for (int i = 0; i < infos.Length; i++)
	{
		infos.GetString(i, info, sizeof(info));
		lines.GetString(i, line, sizeof(line));
		menu.AddItem(info, line);
	}
	delete infos;
	delete lines;
}

static void Search_Add(Menu menu, ArrayList infos, ArrayList lines, int fit, const char[] info, const char[] line)
{
	if (fit == TitanFit_Word)
	{
		menu.AddItem(info, line);
	}
	else if (fit == TitanFit_Inside)
	{
		infos.PushString(info);
		lines.PushString(line);
	}
}

/** The page of a hit: a held contract ("run:<id>") or an offer (its contract id). */
static void Search_OpenRow(int client, const char[] info)
{
	int prefix = strlen(CONTRACT_RUN_ITEM);
	if (strncmp(info, CONTRACT_RUN_ITEM, prefix) == 0)
	{
		ConTracker_Active(client, info[prefix]);
		return;
	}
	// The list this offer is on, where Back goes after a single hit.
	g_iFirst[client][CONTRACT_VIEW_LIST] = 0;
	g_bSideList[client] = false;
	JSONArray offers = Offers_Memory();
	char id[32];
	for (int i = 0; offers != null && i < offers.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(offers.Get(i));
		if (row == null)
		{
			continue;
		}
		row.GetString("contractId", id, sizeof(id));
		bool found = StrEqual(id, info);
		if (found)
		{
			g_bSideList[client] = Offers_IsSide(row);
			if (!g_bSideList[client])
			{
				row.GetString("author", g_sAuthor[client], sizeof(g_sAuthor[]));
				TitanAPI_SanitizeRemoteText(g_sAuthor[client], sizeof(g_sAuthor[]));
			}
		}
		delete row;
		if (found)
		{
			break;
		}
	}
	strcopy(g_sDetailContract[client], sizeof(g_sDetailContract[]), info);
	Offers_Detail(client);
}

public int Search_Handler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_DisplayItem)
	{
		Contracts_PageRow(client, CONTRACT_VIEW_SEARCH, param);
	}
	else if (action == MenuAction_Select)
	{
		g_iFirst[client][CONTRACT_VIEW_SEARCH] = menu.Selection;
		char info[40];
		menu.GetItem(param, info, sizeof(info));
		Search_OpenRow(client, info);
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		ConTracker_Open(client);
	}
	else if (action == MenuAction_End)
	{
		Offers_Closed(menu);
		delete menu;
	}
	return 0;
}

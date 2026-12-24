// titan-players: the top nations (GET /leaderboards/nations), split from rank.sp.
// Picking one opens its players on the leaderboard. `!ntop <text>` and
// `!top <text>` look a country up here by its code, its name or a part of it.

static char g_sNationTyped[MAXPLAYERS + 1][TITAN_SEARCH_LEN]; // the text the list shows the hits of
static int g_iNationsFirst[MAXPLAYERS + 1];                   // first row of the page of the list

/** Begin at the first row, with the countries that fit `typed` ("" is all of them). */
void TopNations_Start(int client, const char[] typed = "")
{
	strcopy(g_sNationTyped[client], sizeof(g_sNationTyped[]), typed);
	g_iNationsFirst[client] = 0;
}

public Action Command_TopNations(int client, int args)
{
	if (!Players_IsHuman(client))
	{
		return Plugin_Handled;
	}
	char typed[TITAN_SEARCH_LEN];
	Lists_Typed(args, typed, sizeof(typed));
	int page = Lists_PageOf(typed, LISTS_MENU_ROWS, LEADERBOARD_LAST_PAGE);
	TopNations_Start(client, page == -1 ? typed : "");
	if (page != -1)
	{
		g_iNationsFirst[client] = page * LISTS_MENU_ROWS;
	}
	TopNations_Fetch(client);
	return Plugin_Handled;
}

static void TopNations_Retry(int client, any data)
{
	TopNations_Fetch(client);
}

/** Load the countries, then show the list or the country that was typed. */
void TopNations_Fetch(int client)
{
	if (!g_bApi)
	{
		Players_Reply(client, "Service temporarily unavailable.");
		return;
	}
	Titan_ShowLoading(client, "Loading the top countries");
	Titan_LoadingRetry(client, TopNations_Retry);
	TitanAPI_Get("/leaderboards/nations", null, OnTopNations, GetClientUserId(client), 300, 0, 300);
}

public void OnTopNations(int status, JSON body, const char[] error, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	if (status != 200 || body == null)
	{
		Titan_LoadingFailed(client, "The leaderboard did not load.");
		return;
	}
	JSONArray items = view_as<JSONArray>(view_as<JSONObject>(body).Get("items"));
	char name[64], code[64], score[24], line[128], before[16], after[32];
	ArrayList codes = new ArrayList(ByteCountToCells(64));
	ArrayList names = new ArrayList(ByteCountToCells(64));
	ArrayList rows = new ArrayList(ByteCountToCells(128));
	int count = items == null ? 0 : items.Length;
	for (int i = 0; i < count; i++)
	{
		JSONObject row = view_as<JSONObject>(items.Get(i));
		row.GetString("name", name, sizeof(name));
		row.GetString("code", code, sizeof(code));
		TitanAPI_SanitizeRemoteText(name, sizeof(name));
		Titan_FormatBigNumber(row.GetInt("score"), score, sizeof(score));
		Format(before, sizeof(before), "#%d ", row.GetInt("rank"));
		Format(after, sizeof(after), "  %s XP", score);
		Lists_Row(line, sizeof(line), before, name, after);
		codes.PushString(code[0] != '\0' ? code : name);
		names.PushString(name);
		rows.PushString(line);
		delete row;
	}
	delete items;
	TopNations_Show(client, codes, names, rows);
	delete codes;
	delete names;
	delete rows;
}

/** The countries that fit the typed text: by its code ("de"), by its whole name, or by a part of it. */
static int TopNations_Find(const char[] typed, ArrayList codes, ArrayList names, ArrayList hits)
{
	char text[64];
	for (int i = 0; i < codes.Length; i++)
	{
		codes.GetString(i, text, sizeof(text));
		if (!StrEqual(text, typed, false))
		{
			names.GetString(i, text, sizeof(text));
		}
		if (StrEqual(text, typed, false))
		{
			hits.Push(i);
			return 1;
		}
	}
	return Lists_Find(names, typed, hits);
}

/** One country that fits opens at once, several are a list, none is said in chat before the whole list. */
static void TopNations_Show(int client, ArrayList codes, ArrayList names, ArrayList rows)
{
	char code[64], name[64], line[128], info[132];
	ArrayList hits = new ArrayList();
	int found = 0;
	if (g_sNationTyped[client][0] != '\0')
	{
		found = TopNations_Find(g_sNationTyped[client], codes, names, hits);
		if (found == 0)
		{
			Players_Reply(client, "No country on the list is called %s%s%s. For a place, type %s!top 100%s.",
				C_BLUE, g_sNationTyped[client], C_WHITE, C_BLUE, C_WHITE);
		}
		if (found <= 1)
		{
			g_sNationTyped[client][0] = '\0'; // Back shows the whole list
		}
	}
	if (found == 1)
	{
		int index = hits.Get(0);
		delete hits;
		codes.GetString(index, code, sizeof(code));
		names.GetString(index, name, sizeof(name));
		g_iNationsFirst[client] = index / LISTS_MENU_ROWS * LISTS_MENU_ROWS;
		Leaderboards_OpenCountry(client, code, name);
		return;
	}
	Menu menu = new Menu(Menu_TopNations, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	strcopy(line, sizeof(line), "Top Nations");
	if (found > 1)
	{
		Lists_Row(line, sizeof(line), "Top Nations -> ", g_sNationTyped[client], "");
	}
	Titan_MenuTitle(menu, "%s", line);
	int count = found > 1 ? found : codes.Length;
	for (int i = 0; i < count; i++)
	{
		int index = found > 1 ? hits.Get(i) : i;
		codes.GetString(index, code, sizeof(code));
		names.GetString(index, name, sizeof(name));
		rows.GetString(index, line, sizeof(line));
		Format(info, sizeof(info), "%s|%s", code, name);
		menu.AddItem(info, line);
	}
	delete hits;
	if (count == 0)
	{
		menu.AddItem("", "No countries found.", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, Lists_First(g_iNationsFirst[client], menu.ItemCount), MENU_TIME_FOREVER);
}

public int Menu_TopNations(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			char info[132], country[2][64];
			menu.GetItem(item, info, sizeof(info));
			g_iNationsFirst[client] = menu.Selection;
			if (ExplodeString(info, "|", country, sizeof(country), sizeof(country[])) == 2)
			{
				Leaderboards_OpenCountry(client, country[0], country[1]);
			}
		}
		case MenuAction_Cancel:
		{
			if (item == MenuCancel_ExitBack && g_sNationTyped[client][0] != '\0')
			{
				// From the hits to every country.
				TopNations_Start(client);
				TopNations_Fetch(client);
			}
			else if (item == MenuCancel_ExitBack)
			{
				Command_Leaderboards(client, 0);
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

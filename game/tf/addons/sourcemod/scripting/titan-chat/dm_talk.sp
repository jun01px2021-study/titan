// titan-chat: private messages (#1967), the screen of one conversation: its last lines,
// oldest on top, a whole message on a key, and older ones. The API marks it read.

/** Opens the conversation with `partner`, or brings the one on screen up to date. */
void DmMenu_Open(int client, const char[] partner, const char[] name)
{
	bool same = g_Dm[client].open && StrEqual(g_Dm[client].partner, partner);
	if (!same)
	{
		char steamId[DM_STEAMID_LEN], shown[DM_NAME_LEN];
		strcopy(steamId, sizeof(steamId), partner);
		strcopy(shown, sizeof(shown), name);
		DmMenu_Leave(client, true);
		strcopy(g_Dm[client].partner, sizeof(DmState::partner), steamId);
		strcopy(g_Dm[client].partnerName, sizeof(DmState::partnerName), shown);
		g_Dm[client].open = true;
		g_DmScreen[client].stop[0] = '\0';
		delete g_DmLines[client];
		if (!Chat_IsGagged(client) && !DmMenu_Listen(client, DmMode_Write))
		{
			Chat_Reply(client, "Another menu waits for your next chat line. Write here with %s!dm <player> <message>%s.", C_BLUE, C_WHITE);
		}
	}
	g_DmScreen[client].reading = false;
	DmMenu_Load(client, 0, same && !g_DmScreen[client].loading && g_DmLines[client] != null);
}

/** A new message of `partner` was shown in chat: the open conversation gets it too. */
void DmMenu_OnNew(int client, const char[] partner)
{
	if (g_Dm[client].open && StrEqual(g_Dm[client].partner, partner) && !g_DmScreen[client].loading && !g_DmScreen[client].reading
		&& g_DmScreen[client].before == 0 && g_DmLines[client] != null)
	{
		DmMenu_Load(client, 0, true);
	}
}

/** `quiet`: without the loading panel, the lines on screen stay until the answer. */
static void DmMenu_Load(int client, int before, bool quiet)
{
	char steamId[DM_STEAMID_LEN], path[96], number[16];
	if (!g_bApi || !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		DmMenu_Leave(client, false);
		Chat_Reply(client, "Private messages do not work right now.");
		return;
	}
	g_DmScreen[client].before = before;
	g_DmScreen[client].quiet = quiet;
	int asked = DmMenu_Ask(client);
	if (!quiet)
	{
		g_DmScreen[client].loading = true;
		Titan_ShowLoading(client, "Loading the conversation");
		Titan_LoadingRetry(client, DmMenu_OpenRetry);
	}
	StringMap query = new StringMap();
	query.SetString("limit", "5");
	if (before > 0)
	{
		IntToString(before, number, sizeof(number));
		query.SetString("before", number);
	}
	FormatEx(path, sizeof(path), "/players/%s/messages/%s", steamId, g_Dm[client].partner);
	TitanAPI_Get(path, query, DmMenu_OnConversation, asked);
	delete query;
}

static void DmMenu_OpenRetry(int client, any data)
{
	char partner[DM_STEAMID_LEN], name[DM_NAME_LEN];
	strcopy(partner, sizeof(partner), g_Dm[client].partner);
	strcopy(name, sizeof(name), g_Dm[client].partnerName);
	DmMenu_Open(client, partner, name);
}

public void DmMenu_OnConversation(int status, JSON body, const char[] error, any data)
{
	int client = DmMenu_Asker(data);
	if (client == 0)
	{
		return;
	}
	bool quiet = g_DmScreen[client].quiet;
	g_DmScreen[client].loading = false;
	if (!g_Dm[client].open || (quiet && g_DmScreen[client].reading))
	{
		return;
	}
	if (!quiet && !Titan_HideLoading(client))
	{
		DmMenu_Leave(client, false); // another menu has the screen
		return;
	}
	if (status != 200 || body == null)
	{
		if (!quiet)
		{
			DmMenu_Leave(client, false);
			Titan_LoadingFailed(client, "The conversation did not load.");
		}
		return;
	}
	DmMenu_Keep(client, view_as<JSONObject>(body));
	DmMenu_Panel(client);
}

/** Copies the answer: it is only valid during the callback. */
static void DmMenu_Keep(int client, JSONObject answer)
{
	answer.GetString("name", g_Dm[client].partnerName, sizeof(DmState::partnerName));
	answer.GetString("stop", g_DmScreen[client].stop, sizeof(DmScreen::stop));
	TitanAPI_SanitizeRemoteText(g_Dm[client].partnerName, sizeof(DmState::partnerName));
	TitanAPI_SanitizeRemoteText(g_DmScreen[client].stop, sizeof(DmScreen::stop));
	g_DmScreen[client].older = answer.IsNull("nextBefore") ? 0 : answer.GetInt("nextBefore");
	delete g_DmLines[client];
	g_DmLines[client] = new ArrayList(sizeof(DmLine));
	int newest = 0;
	static DmLine line;
	JSONArray items = view_as<JSONArray>(answer.Get("items"));
	for (int i = 0; items != null && i < items.Length && i < DM_ROWS; i++)
	{
		JSONObject item = view_as<JSONObject>(items.Get(i));
		line.at = item.GetInt("at");
		line.seq = item.GetInt("seq");
		line.mine = item.GetBool("mine");
		item.GetString("text", line.text, sizeof(DmLine::text));
		delete item;
		TitanAPI_SanitizeRemoteText(line.text, sizeof(DmLine::text));
		g_DmLines[client].PushArray(line);
		if (!line.mine && line.seq > newest)
		{
			newest = line.seq;
		}
	}
	delete items;
	if (newest > 0)
	{
		Dm_SetSeen(client, g_Dm[client].partner, newest);
	}
	if (newest > 0 && g_DmScreen[client].before == 0 && answer.GetInt("unread") > 0)
	{
		DmMenu_MarkRead(client, newest);
	}
	if (g_DmScreen[client].stop[0] != '\0' && g_Dm[client].mode == DmMode_Write)
	{
		DmMenu_StopListening(client);
		g_Dm[client].stopped = GetEngineTime();
	}
}

/** Nobody waits on this: a conversation titan.tf did not mark stays unread there. */
static void DmMenu_MarkRead(int client, int seq)
{
	char steamId[DM_STEAMID_LEN], path[96];
	if (TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		JSONObject body = new JSONObject();
		body.SetInt("seq", seq);
		FormatEx(path, sizeof(path), "/players/%s/messages/%s/read", steamId, g_Dm[client].partner);
		TitanAPI_Post(path, body, DmMenu_OnRead);
		delete body;
	}
}

public void DmMenu_OnRead(int status, JSON body, const char[] error, any data)
{
}

void DmMenu_Panel(int client)
{
	char path[DM_NAME_LEN + 16], shown[DM_SHOWN_LEN];
	static char text[DM_FULL_LEN + 96];
	FormatEx(path, sizeof(path), "Messages -> %s", g_Dm[client].partnerName);
	Panel panel = TitanMenu_Page(path);
	static DmLine line;
	int count = g_DmLines[client] == null ? 0 : g_DmLines[client].Length;
	for (int i = count - 1; i >= 0; i--)
	{
		g_DmLines[client].GetArray(i, line);
		FormatEx(text, sizeof(text), "%s: %s", line.mine ? "You" : g_Dm[client].partnerName, line.text);
		TitanMenu_Fit(shown, sizeof(shown), text);
		panel.CurrentKey = count - i;
		panel.DrawItem(shown);
	}
	if (count == 0)
	{
		panel.DrawText("No messages yet.");
	}
	if (g_DmScreen[client].stop[0] != '\0')
	{
		char stop[96];
		Titan_WrapText(g_DmScreen[client].stop, stop, sizeof(stop), TITAN_MENU_WIDTH);
		panel.DrawText(stop);
	}
	else if (Chat_IsGagged(client))
	{
		panel.DrawText("You are muted in chat.");
	}
	else if (g_Dm[client].mode == DmMode_Write)
	{
		panel.DrawText("Type in chat to write to them.");
	}
	else
	{
		panel.CurrentKey = DM_KEY_WRITE;
		panel.DrawItem("Write a message");
	}
	if (g_DmScreen[client].older > 0)
	{
		panel.CurrentKey = DM_KEY_OLDER;
		panel.DrawItem("Older messages");
	}
	TitanMenu_PageEnd(panel, true, false);
	DmMenu_Send(client, panel, DmMenu_PanelHandler);
}

/** Exit, another menu on top, or a lost screen: true when that was handled here. */
static bool DmMenu_Closed(int client, MenuAction action, int key)
{
	if ((action != MenuAction_Select && action != MenuAction_Cancel) || !Chat_IsHuman(client) || !g_Dm[client].open)
	{
		return true;
	}
	if (action == MenuAction_Cancel)
	{
		if (!g_DmScreen[client].sending && !g_DmScreen[client].loading)
		{
			DmMenu_Leave(client, false);
		}
		return true;
	}
	if (g_DmScreen[client].loading)
	{
		return true; // a key of the panel before
	}
	if (key == TITAN_MENU_KEY_EXIT || g_DmLines[client] == null)
	{
		DmMenu_Leave(client, true);
		return true;
	}
	return false;
}

public int DmMenu_PanelHandler(Menu menu, MenuAction action, int client, int key)
{
	if (DmMenu_Closed(client, action, key))
	{
		return 0;
	}
	int count = g_DmLines[client].Length;
	if (key >= 1 && key <= count)
	{
		g_DmScreen[client].reading = true;
		g_DmScreen[client].line = count - key;
		g_DmScreen[client].textPage = 0;
		DmMenu_TextPanel(client);
	}
	else if (key == DM_KEY_WRITE)
	{
		if (!DmMenu_Listen(client, DmMode_Write))
		{
			Chat_Reply(client, "Another menu waits for your next chat line. Write here with %s!dm <player> <message>%s.", C_BLUE, C_WHITE);
		}
		DmMenu_Panel(client);
	}
	else if (key == DM_KEY_OLDER && g_DmScreen[client].older > 0)
	{
		DmMenu_Load(client, g_DmScreen[client].older, false);
	}
	else if (key == TITAN_MENU_KEY_BACK && g_DmScreen[client].before > 0)
	{
		DmMenu_Load(client, 0, false);
	}
	else
	{
		DmMenu_ListBack(client);
	}
	return 0;
}

/** One whole message, over as many screens as it needs. */
static void DmMenu_TextPanel(int client)
{
	static DmLine line;
	static char text[DM_FULL_LEN + 512];
	char ago[32], path[DM_NAME_LEN + 16], shown[DM_PAGE_BYTES + 8];
	g_DmLines[client].GetArray(g_DmScreen[client].line, line);
	Titan_TimeAgo(line.at, g_bApi ? TitanAPI_Now() : GetTime(), ago, sizeof(ago));
	FormatEx(text, sizeof(text), "%s, %s\n%s", line.mine ? "You" : g_Dm[client].partnerName, ago, line.text);
	Titan_WrapText(text, text, sizeof(text), DM_PAGE_WIDTH);
	int page = g_DmScreen[client].textPage;
	int pages = Titan_TextPage(text, DM_PAGE_BYTES, page, shown, sizeof(shown));
	g_DmScreen[client].textPage = page;
	g_DmScreen[client].textPages = pages;
	FormatEx(path, sizeof(path), "Messages -> %s", g_Dm[client].partnerName);
	Panel panel = TitanMenu_Page(path, page + 1, pages);
	panel.DrawText(shown);
	TitanMenu_PageEnd(panel, true, page + 1 < pages);
	DmMenu_Send(client, panel, DmMenu_TextHandler);
}

public int DmMenu_TextHandler(Menu menu, MenuAction action, int client, int key)
{
	if (DmMenu_Closed(client, action, key))
	{
		return 0;
	}
	if (key == TITAN_MENU_KEY_NEXT && g_DmScreen[client].textPage + 1 < g_DmScreen[client].textPages)
	{
		g_DmScreen[client].textPage++;
		DmMenu_TextPanel(client);
		return 0;
	}
	if (key == TITAN_MENU_KEY_BACK && g_DmScreen[client].textPage > 0)
	{
		g_DmScreen[client].textPage--;
		DmMenu_TextPanel(client);
		return 0;
	}
	g_DmScreen[client].reading = false;
	DmMenu_Panel(client);
	if (g_DmScreen[client].before == 0)
	{
		DmMenu_Load(client, 0, true); // what came in while the text was open
	}
	return 0;
}

// titan-players: the website notifications of a player in game (#1933).
// `!inbox` lists them, newest first, five to a page: GET /players/:id/inbox
// (services/game/players-chat/inbox). Text after the command searches them. A
// pick shows the whole text and marks it read, also on the website:
// POST /players/:id/inbox/read, which also marks all of them read. The rows of the page on screen are kept, so
// the way back from a text needs no request.

#include <titan/menu>
#include <titan/perf>
#include <titan/common/wrap>

#define INBOX_ROWS 5
#define INBOX_KEY_SITE 6
#define INBOX_KEY_ALL 7
/** The same key: a search has "Show all", the whole list "Mark all as read". */
#define INBOX_KEY_READ_ALL 7
/** On the panel of one notification. */
#define INBOX_KEY_OPEN_NEXT 2
#define INBOX_ID_LEN 32
#define INBOX_CURSOR_LEN 192
#define INBOX_QUERY_LEN 64
/** The API sends at most 1,200 characters. */
#define INBOX_TEXT_LEN 2048
/** One screen of a text, and the characters of one of its lines. */
#define INBOX_PAGE_BYTES 260
#define INBOX_WIDTH 40

enum struct InboxRow
{
	char id[INBOX_ID_LEN]; // first: ArrayList.FindString looks here
	char title[128];
	char text[INBOX_TEXT_LEN];
	char link[MOTD_PATH_MAX];
	int at;
	bool read;
}

enum struct InboxState
{
	char query[INBOX_QUERY_LEN]; // "" shows all
	int page;      // on screen, from 0
	bool next;     // there is a page after it
	int unread;
	int request;   // number of the last list request: an older answer is dropped
	float since;   // when the page was asked for (titan-perf)
	int open;      // row whose text is on screen
	int textPage;
	int textPages;
}

static InboxState s_Inbox[MAXPLAYERS + 1];
static ArrayList s_InboxRows[MAXPLAYERS + 1];    // of InboxRow: the page on screen
static ArrayList s_InboxCursors[MAXPLAYERS + 1]; // where each page seen so far starts

void Inbox_Init()
{
	RegConsoleCmd("sm_inbox", Command_Inbox, "Read your notifications, or search them: sm_inbox [words]");
	RegConsoleCmd("sm_mail", Command_Inbox, "Read your notifications, or search them: sm_inbox [words]");
	RegConsoleCmd("sm_noti", Command_Inbox, "Read your notifications, or search them: sm_inbox [words]");
	RegConsoleCmd("sm_notification", Command_Inbox, "Read your notifications, or search them: sm_inbox [words]");
	RegConsoleCmd("sm_notifications", Command_Inbox, "Read your notifications, or search them: sm_inbox [words]");
}

void Inbox_OnDisconnect(int client)
{
	delete s_InboxRows[client];
	delete s_InboxCursors[client];
	InboxState fresh;
	s_Inbox[client] = fresh;
}

public Action Command_Inbox(int client, int args)
{
	if (Players_IsHuman(client))
	{
		char typed[INBOX_QUERY_LEN];
		Lists_Typed(args, typed, sizeof(typed));
		Inbox_Show(client, typed);
	}
	return Plugin_Handled;
}

/** The newest notifications, or with `query` those with these words. */
void Inbox_Show(int client, const char[] query = "")
{
	strcopy(s_Inbox[client].query, sizeof(InboxState::query), query);
	delete s_InboxCursors[client];
	Inbox_Load(client, 0);
}

/* ---------------------------------- list ----------------------------------- */

static void Inbox_Load(int client, int page)
{
	char steamId[24], path[64], cursor[INBOX_CURSOR_LEN];
	if (!g_bApi || !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		Players_Reply(client, "Service temporarily unavailable.");
		return;
	}
	if (s_InboxCursors[client] == null)
	{
		s_InboxCursors[client] = new ArrayList(ByteCountToCells(INBOX_CURSOR_LEN));
		s_InboxCursors[client].PushString("");
	}
	if (page < 0 || page >= s_InboxCursors[client].Length)
	{
		page = 0;
	}
	s_Inbox[client].page = page;
	s_Inbox[client].since = GetEngineTime();
	s_Inbox[client].request = (s_Inbox[client].request + 1) & 0x7FFF;
	Titan_ShowLoading(client, "Loading your notifications");
	Titan_LoadingRetry(client, Inbox_Retry);
	StringMap query = new StringMap();
	query.SetString("limit", "5");
	if (s_Inbox[client].query[0] != '\0')
	{
		query.SetString("q", s_Inbox[client].query);
	}
	s_InboxCursors[client].GetString(page, cursor, sizeof(cursor));
	if (cursor[0] != '\0')
	{
		query.SetString("cursor", cursor);
	}
	FormatEx(path, sizeof(path), "/players/%s/inbox", steamId);
	TitanAPI_Get(path, query, Inbox_OnPage, GetClientUserId(client) | (s_Inbox[client].request << 16));
	delete query;
}

static void Inbox_Retry(int client, any data)
{
	Inbox_Load(client, s_Inbox[client].page);
}

public void Inbox_OnPage(int status, JSON body, const char[] error, any data)
{
	int asked = data;
	int client = GetClientOfUserId(asked & 0xFFFF);
	if (client == 0 || (asked >>> 16) != s_Inbox[client].request || !Titan_HideLoading(client))
	{
		return;
	}
	if (status != 200 || body == null || s_InboxCursors[client] == null)
	{
		Titan_LoadingFailed(client, "Your notifications did not load.");
		return;
	}
	TitanPerf_Log("inbox", "api", s_Inbox[client].since);
	Inbox_Keep(client, view_as<JSONObject>(body));
	Inbox_Panel(client);
}

/** Copies the answer: it is only valid during the callback. */
static void Inbox_Keep(int client, JSONObject body)
{
	char cursor[INBOX_CURSOR_LEN];
	s_Inbox[client].unread = body.GetInt("unread");
	s_Inbox[client].next = !body.IsNull("nextCursor") && body.GetString("nextCursor", cursor, sizeof(cursor));
	s_InboxCursors[client].Resize(s_Inbox[client].page + 1);
	if (s_Inbox[client].next)
	{
		s_InboxCursors[client].PushString(cursor);
	}
	delete s_InboxRows[client];
	s_InboxRows[client] = new ArrayList(sizeof(InboxRow));
	JSONArray items = view_as<JSONArray>(body.Get("items"));
	static InboxRow row;
	for (int i = 0; items != null && i < items.Length && i < INBOX_ROWS; i++)
	{
		JSONObject item = view_as<JSONObject>(items.Get(i));
		item.GetString("id", row.id, sizeof(InboxRow::id));
		item.GetString("title", row.title, sizeof(InboxRow::title));
		item.GetString("text", row.text, sizeof(InboxRow::text));
		item.GetString("link", row.link, sizeof(InboxRow::link));
		row.at = item.GetInt("at");
		row.read = item.GetBool("read");
		delete item;
		TitanAPI_SanitizeRemoteText(row.title, sizeof(InboxRow::title));
		TitanAPI_SanitizeRemoteText(row.text, sizeof(InboxRow::text));
		Titan_OneLine(row.title);
		Titan_OneLine(row.text);
		s_InboxRows[client].PushArray(row);
	}
	delete items;
}

static void Inbox_Panel(int client)
{
	int page = s_Inbox[client].page;
	char title[160], path[96], sub[48];
	strcopy(path, sizeof(path), "Inbox");
	if (s_Inbox[client].query[0] != '\0')
	{
		FormatEx(path, sizeof(path), "Inbox -> \"%s\"", s_Inbox[client].query);
	}
	FormatEx(sub, sizeof(sub), "%d unread", s_Inbox[client].unread);
	if (page > 0 || s_Inbox[client].next)
	{
		Format(sub, sizeof(sub), "%s, page %d", sub, page + 1);
	}
	TitanMenu_Header(title, sizeof(title), path, sub);
	Panel panel = new Panel();
	Titan_PanelTitle(panel, title);

	static InboxRow row;
	char line[160], shown[96];
	int count = s_InboxRows[client].Length;
	for (int i = 0; i < count; i++)
	{
		s_InboxRows[client].GetArray(i, row);
		if (row.title[0] != '\0')
		{
			FormatEx(line, sizeof(line), "%s%s: %s", row.read ? "" : "* ", row.title, row.text);
		}
		else
		{
			FormatEx(line, sizeof(line), "%s%s", row.read ? "" : "* ", row.text);
		}
		TitanMenu_Fit(shown, sizeof(shown), line);
		panel.CurrentKey = i + 1;
		panel.DrawItem(shown);
	}
	if (count == 0)
	{
		panel.DrawText(s_Inbox[client].query[0] != '\0' ? "No notification has these words." : "You have no notifications.");
	}
	panel.CurrentKey = INBOX_KEY_SITE;
	panel.DrawItem("Open on titan.tf");
	if (s_Inbox[client].query[0] != '\0')
	{
		panel.CurrentKey = INBOX_KEY_ALL;
		panel.DrawItem("Show all");
	}
	else if (s_Inbox[client].unread > 0)
	{
		panel.CurrentKey = INBOX_KEY_READ_ALL;
		panel.DrawItem("Mark all as read");
	}
	TitanMenu_PageEnd(panel, true, s_Inbox[client].next);
	panel.Send(client, Inbox_PanelHandler, MENU_TIME_FOREVER);
	delete panel;
}

public int Inbox_PanelHandler(Menu menu, MenuAction action, int client, int key)
{
	if (action != MenuAction_Select || !Players_IsHuman(client) || s_InboxRows[client] == null)
	{
		return 0;
	}
	if (key >= 1 && key <= s_InboxRows[client].Length)
	{
		Inbox_Open(client, key - 1);
	}
	else if (key == INBOX_KEY_SITE)
	{
		Motd_OpenSite(client, "/notifications");
		Inbox_Panel(client);
	}
	else if (key == INBOX_KEY_ALL && s_Inbox[client].query[0] != '\0')
	{
		Inbox_Show(client);
	}
	else if (key == INBOX_KEY_READ_ALL && s_Inbox[client].unread > 0)
	{
		Inbox_ReadAll(client);
	}
	else if (key == TITAN_MENU_KEY_NEXT && s_Inbox[client].next)
	{
		Inbox_Load(client, s_Inbox[client].page + 1);
	}
	else if (key == TITAN_MENU_KEY_BACK && s_Inbox[client].page > 0)
	{
		Inbox_Load(client, s_Inbox[client].page - 1);
	}
	else if (key == TITAN_MENU_KEY_BACK)
	{
		Today_Show(client);
	}
	return 0;
}

/** "Mark all as read" (#2029): the same page returns, without the stars. */
static void Inbox_ReadAll(int client)
{
	char steamId[24], path[64];
	if (!g_bApi || GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") != FeatureStatus_Available
		|| !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		Players_Reply(client, "Service temporarily unavailable.");
		return;
	}
	s_Inbox[client].request = (s_Inbox[client].request + 1) & 0x7FFF;
	Titan_ShowLoading(client, "Marking all as read");
	Titan_LoadingRetry(client, Inbox_ReadAllRetry);
	JSONObject body = new JSONObject();
	body.SetBool("all", true);
	FormatEx(path, sizeof(path), "/players/%s/inbox/read", steamId);
	TitanAPI_Post(path, body, Inbox_OnReadAll, GetClientUserId(client) | (s_Inbox[client].request << 16));
	delete body;
}

static void Inbox_ReadAllRetry(int client, any data)
{
	Inbox_ReadAll(client);
}

public void Inbox_OnReadAll(int status, JSON body, const char[] error, any data)
{
	int asked = data;
	int client = GetClientOfUserId(asked & 0xFFFF);
	if (client == 0 || (asked >>> 16) != s_Inbox[client].request)
	{
		return;
	}
	bool done = status == 200 && body != null && s_InboxRows[client] != null;
	if (done)
	{
		s_Inbox[client].unread = view_as<JSONObject>(body).GetInt("unread");
		for (int i = 0; i < s_InboxRows[client].Length; i++)
		{
			s_InboxRows[client].Set(i, true, InboxRow::read);
		}
	}
	if (!Titan_HideLoading(client))
	{
		return; // the player opened something else
	}
	if (!done)
	{
		Titan_LoadingFailed(client, "Your notifications are not marked as read.");
		return;
	}
	Inbox_Panel(client);
}

/* -------------------------------- one text --------------------------------- */

static void Inbox_Open(int client, int index)
{
	s_Inbox[client].open = index;
	s_Inbox[client].textPage = 0;
	Inbox_MarkRead(client, index);
	Inbox_TextPanel(client);
}

static void Inbox_TextPanel(int client)
{
	static InboxRow row;
	static char text[INBOX_TEXT_LEN + 512];
	char ago[32], shown[INBOX_PAGE_BYTES + 8];
	s_InboxRows[client].GetArray(s_Inbox[client].open, row);
	Titan_TimeAgo(row.at, g_bApi ? TitanAPI_Now() : GetTime(), ago, sizeof(ago));
	if (row.title[0] != '\0')
	{
		FormatEx(text, sizeof(text), "%s\n%s\n%s", row.title, row.text, ago);
	}
	else
	{
		FormatEx(text, sizeof(text), "%s\n%s", row.text, ago);
	}
	Titan_WrapText(text, text, sizeof(text), INBOX_WIDTH);
	int page = s_Inbox[client].textPage;
	int pages = Titan_TextPage(text, INBOX_PAGE_BYTES, page, shown, sizeof(shown));
	s_Inbox[client].textPage = page;
	s_Inbox[client].textPages = pages;
	Panel panel = TitanMenu_Page("Inbox -> Notification", page + 1, pages);
	panel.DrawText(shown);
	panel.DrawText(" ");
	if (row.link[0] == '/')
	{
		panel.CurrentKey = 1;
		panel.DrawItem("Open on titan.tf");
	}
	if (s_Inbox[client].open + 1 < s_InboxRows[client].Length)
	{
		panel.CurrentKey = INBOX_KEY_OPEN_NEXT;
		panel.DrawItem("Next notification");
	}
	TitanMenu_PageEnd(panel, true, page + 1 < pages);
	panel.Send(client, Inbox_TextHandler, MENU_TIME_FOREVER);
	delete panel;
}

public int Inbox_TextHandler(Menu menu, MenuAction action, int client, int key)
{
	if (action != MenuAction_Select || !Players_IsHuman(client) || s_InboxRows[client] == null
		|| s_Inbox[client].open >= s_InboxRows[client].Length)
	{
		return 0;
	}
	if (key == 1)
	{
		static InboxRow row;
		s_InboxRows[client].GetArray(s_Inbox[client].open, row);
		if (row.link[0] == '/')
		{
			Motd_OpenSite(client, row.link);
			Inbox_TextPanel(client);
		}
	}
	else if (key == INBOX_KEY_OPEN_NEXT && s_Inbox[client].open + 1 < s_InboxRows[client].Length)
	{
		Inbox_Open(client, s_Inbox[client].open + 1);
	}
	else if (key == TITAN_MENU_KEY_NEXT && s_Inbox[client].textPage + 1 < s_Inbox[client].textPages)
	{
		s_Inbox[client].textPage++;
		Inbox_TextPanel(client);
	}
	else if (key == TITAN_MENU_KEY_BACK && s_Inbox[client].textPage > 0)
	{
		s_Inbox[client].textPage--;
		Inbox_TextPanel(client);
	}
	else if (key == TITAN_MENU_KEY_BACK)
	{
		Inbox_Panel(client);
	}
	return 0;
}

/** Nobody waits on this: a row the website did not mark keeps its star. */
static void Inbox_MarkRead(int client, int index)
{
	static InboxRow row;
	char steamId[24], path[64];
	s_InboxRows[client].GetArray(index, row);
	if (row.read || !g_bApi || GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") != FeatureStatus_Available
		|| !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		return;
	}
	DataPack pack = new DataPack();
	pack.WriteCell(GetClientUserId(client));
	pack.WriteString(row.id);
	JSONObject body = new JSONObject();
	body.SetString("id", row.id);
	FormatEx(path, sizeof(path), "/players/%s/inbox/read", steamId);
	TitanAPI_Post(path, body, Inbox_OnRead, pack);
	delete body;
}

public void Inbox_OnRead(int status, JSON body, const char[] error, any data)
{
	char id[INBOX_ID_LEN];
	DataPack pack = view_as<DataPack>(data);
	pack.Reset();
	int client = GetClientOfUserId(pack.ReadCell());
	pack.ReadString(id, sizeof(id));
	delete pack;
	if (client == 0 || status != 200 || body == null || s_InboxRows[client] == null)
	{
		return;
	}
	s_Inbox[client].unread = view_as<JSONObject>(body).GetInt("unread");
	int index = s_InboxRows[client].FindString(id);
	if (index >= 0)
	{
		s_InboxRows[client].Set(index, true, InboxRow::read);
	}
}

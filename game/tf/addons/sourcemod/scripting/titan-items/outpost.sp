// titan-items: the Outpost of titan.tf in game (#1379). `!outpost` lists the
// open trade listings, titan and TF2 items, newest or bumped first, five to a
// page: GET /outpost (services/game/outpost). `!outpost team captain` lists
// those with that item on either side (#1932). A page is one read whatever the
// length of the list; the way back uses the cursors of the pages already seen.
// Picking a listing opens its details (outpost_details.sp).

#define OUTPOST_ROWS 5
/** "titan/<24 hex>" or "tf2/<24 hex>": the end of a listing's path. */
#define OUTPOST_REF_LEN 32
#define OUTPOST_CURSOR_LEN 128
/** Room for a Has or Wants text of the API at any width. */
#define OUTPOST_TEXT_LEN 256
/** One listing is one menu line (#1704): its Has and Wants texts are cut to fit; its page shows them whole. */
#define OUTPOST_WIDTH "32"
#define OUTPOST_ROW_BYTES 32
/** Room kept for the Wants text when the Has text is long. */
#define OUTPOST_WANTS_BYTES 11
/** Room for the item somebody searches in the title and in "no listing". */
#define OUTPOST_ITEM_BYTES 24
#define OUTPOST_KEY_FILTER 6
/** A page somebody just read is shown again without a round trip. */
#define OUTPOST_FRESH_SECONDS 15

enum OutpostFilter
{
	Outpost_All = 0,
	Outpost_Titan,
	Outpost_Tf2,
	Outpost_Mine,
	Outpost_Here
}

static const char g_sOutpostFilters[][] =
{
	"All listings",
	"titan.tf items",
	"TF2 items",
	"My listings",
	"Players on this server"
};

/** What players type for a filter: "!outpost tf2". */
static const char g_sOutpostWords[][] =
{
	"all|everything",
	"titan",
	"tf2",
	"mine|my",
	"here|server|players"
};

enum struct OutpostState
{
	OutpostFilter filter;
	char item[TITAN_SEARCH_LEN]; // only listings with this item, "" for all
	int page;       // on screen, from 0
	bool next;      // there is a page after it
	int rows;
	float since;    // when the page was asked for (titan-perf)
}

static OutpostState g_Outpost[MAXPLAYERS + 1];
static char g_sOutpostRows[MAXPLAYERS + 1][OUTPOST_ROWS][OUTPOST_REF_LEN];
/** Where each page seen so far starts; "" for the first. */
static ArrayList g_hOutpostCursors[MAXPLAYERS + 1];

void Outpost_Init()
{
	RegConsoleCmd("sm_outpost", Command_Outpost, "Browse the trade listings of the Outpost: sm_outpost [item|titan|tf2|mine|here]");
	RegConsoleCmd("sm_posts", Command_Posts, "Browse the trade posts of other players.");
	RegConsoleCmd("sm_tradeposts", Command_Posts, "Browse the trade posts of other players.");
}

void Outpost_OnClientDisconnect(int client)
{
	delete g_hOutpostCursors[client];
	OutpostState fresh;
	g_Outpost[client] = fresh;
}

public Action Command_Outpost(int client, int args)
{
	if (Items_IsHuman(client))
	{
		char typed[TITAN_SEARCH_LEN];
		int filter = view_as<int>(Outpost_All);
		if (Items_TypedText(args, typed, sizeof(typed)) && Outpost_FindFilter(typed, filter))
		{
			typed[0] = '\0'; // a filter word is no item
		}
		Outpost_Browse(client, view_as<OutpostFilter>(filter), typed);
	}
	return Plugin_Handled;
}

/** The Outpost with titan.tf items only: what the website calls trade posts. */
public Action Command_Posts(int client, int args)
{
	if (Items_IsHuman(client))
	{
		Outpost_Browse(client, Outpost_Titan);
	}
	return Plugin_Handled;
}

/** The filter a word stands for. */
static bool Outpost_FindFilter(const char[] typed, int &filter)
{
	for (int i = 0; i < sizeof(g_sOutpostWords); i++)
	{
		if (TitanSearch_Fit(g_sOutpostWords[i], typed) == TitanFit_Word)
		{
			filter = i;
			return true;
		}
	}
	return false;
}

/** The first page under `filter`, or of the listings with `item`. */
static void Outpost_Browse(int client, OutpostFilter filter, const char[] item = "")
{
	g_Outpost[client].filter = filter;
	strcopy(g_Outpost[client].item, TITAN_SEARCH_LEN, item);
	delete g_hOutpostCursors[client];
	Outpost_Load(client, 0);
}

/** The page the player left for a listing's details. */
void Outpost_Return(int client)
{
	Outpost_Load(client, g_Outpost[client].page);
}

/** "titan/<id>" of a listing in an answer. */
void Outpost_Ref(JSONObject listing, char[] out, int maxlen)
{
	char kind[8], id[OUTPOST_REF_LEN];
	listing.GetString("kind", kind, sizeof(kind));
	listing.GetString("id", id, sizeof(id));
	Format(out, maxlen, "%s/%s", kind, id);
}

/** Text of the website on one menu line, at most `bytes` bytes and never half a character. */
void Outpost_Clean(char[] text, int maxlen, int bytes)
{
	TitanAPI_SanitizeRemoteText(text, maxlen);
	Titan_OneLine(text);
	int end = 0;
	while (text[end] != '\0')
	{
		int next = end + Titan_WrapCharBytes(text, end);
		if (next > bytes)
		{
			text[end] = '\0';
			return;
		}
		end = next;
	}
}

static void Outpost_Load(int client, int page)
{
	if (!g_bApi)
	{
		Items_Unavailable(client);
		return;
	}
	if (g_hOutpostCursors[client] == null)
	{
		g_hOutpostCursors[client] = new ArrayList(ByteCountToCells(OUTPOST_CURSOR_LEN));
		g_hOutpostCursors[client].PushString("");
	}
	if (page < 0 || page >= g_hOutpostCursors[client].Length)
	{
		page = 0;
	}
	char steamId[24];
	if (g_Outpost[client].filter == Outpost_Mine && !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		Items_Unavailable(client);
		return;
	}
	g_Outpost[client].page = page;
	g_Outpost[client].since = GetEngineTime();
	Items_Loading(client);
	Titan_LoadingRetry(client, Outpost_Retry);
	StringMap query = new StringMap();
	query.SetString("width", OUTPOST_WIDTH);
	switch (g_Outpost[client].filter)
	{
		case Outpost_Titan: query.SetString("kind", "titan");
		case Outpost_Tf2: query.SetString("kind", "tf2");
		case Outpost_Mine: query.SetString("trader", steamId);
		case Outpost_Here: query.SetString("here", "1");
	}
	if (g_Outpost[client].item[0] != '\0')
	{
		query.SetString("item", g_Outpost[client].item);
	}
	char cursor[OUTPOST_CURSOR_LEN];
	g_hOutpostCursors[client].GetString(page, cursor, sizeof(cursor));
	if (cursor[0] != '\0')
	{
		query.SetString("cursor", cursor);
	}
	TitanAPI_Get("/outpost", query, Outpost_OnPage, Items_RequestData(client), OUTPOST_FRESH_SECONDS, 0, OUTPOST_FRESH_SECONDS);
	delete query;
}

static void Outpost_Retry(int client, any data)
{
	Outpost_Load(client, g_Outpost[client].page);
}

public void Outpost_OnPage(int status, JSON body, const char[] error, any data)
{
	int client = Items_RequestClient(data);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	if (status != 200 || body == null || g_hOutpostCursors[client] == null)
	{
		Titan_LoadingFailed(client, "The trade listings did not load.");
		return;
	}
	TitanPerf_Log("outpost", "api", g_Outpost[client].since);
	Outpost_Panel(client, view_as<JSONObject>(body));
}

static void Outpost_Panel(int client, JSONObject body)
{
	int page = g_Outpost[client].page;
	char cursor[OUTPOST_CURSOR_LEN];
	g_Outpost[client].next = !body.IsNull("nextCursor") && body.GetString("nextCursor", cursor, sizeof(cursor));
	g_hOutpostCursors[client].Resize(page + 1);
	if (g_Outpost[client].next)
	{
		g_hOutpostCursors[client].PushString(cursor);
	}

	char title[96], path[64], counter[16], item[TITAN_SEARCH_LEN];
	Outpost_Searched(client, item, sizeof(item));
	if (item[0] == '\0')
	{
		strcopy(item, sizeof(item), g_sOutpostFilters[view_as<int>(g_Outpost[client].filter)]);
	}
	Format(path, sizeof(path), "Outpost -> %s", item);
	Format(counter, sizeof(counter), "Page %d", page + 1);
	TitanMenu_Header(title, sizeof(title), path, page > 0 || g_Outpost[client].next ? counter : "");
	Panel panel = new Panel();
	Titan_PanelTitle(panel, title);

	JSONArray rows = view_as<JSONArray>(body.Get("items"));
	int count = rows == null ? 0 : rows.Length;
	if (count > OUTPOST_ROWS)
	{
		count = OUTPOST_ROWS;
	}
	g_Outpost[client].rows = count;
	char line[160];
	for (int i = 0; i < count; i++)
	{
		JSONObject row = view_as<JSONObject>(rows.Get(i));
		Outpost_Ref(row, g_sOutpostRows[client][i], OUTPOST_REF_LEN);
		Outpost_Row(row, line, sizeof(line));
		delete row;
		panel.CurrentKey = i + 1;
		panel.DrawItem(line);
	}
	delete rows;
	if (count == 0)
	{
		Outpost_EmptyText(client, line, sizeof(line));
		panel.DrawText(line);
	}
	panel.CurrentKey = OUTPOST_KEY_FILTER;
	panel.DrawItem("Filter");
	TitanMenu_PageEnd(panel, page > 0 || CommandExists("sm_today"), g_Outpost[client].next);
	panel.Send(client, Outpost_PanelHandler, MENU_TIME_FOREVER);
	delete panel;
}

/** "<has> for <wants>" on one line: the trader and the whole texts are on the listing's own page. */
static void Outpost_Row(JSONObject row, char[] out, int maxlen)
{
	char has[OUTPOST_TEXT_LEN], wants[OUTPOST_TEXT_LEN];
	row.GetString("has", has, sizeof(has));
	row.GetString("wants", wants, sizeof(wants));
	int room = OUTPOST_ROW_BYTES - strlen(" for ");
	Outpost_Clean(has, sizeof(has), room);
	int left = room - strlen(has);
	Outpost_Clean(wants, sizeof(wants), left > OUTPOST_WANTS_BYTES ? left : OUTPOST_WANTS_BYTES);
	Outpost_Clean(has, sizeof(has), room - strlen(wants));
	Format(out, maxlen, "%s for %s", has, wants);
}

/** The item the player searches, short enough for a menu line; "" for none. */
static void Outpost_Searched(int client, char[] out, int maxlen)
{
	strcopy(out, maxlen, g_Outpost[client].item);
	Outpost_Clean(out, maxlen, OUTPOST_ITEM_BYTES);
}

static void Outpost_EmptyText(int client, char[] out, int maxlen)
{
	if (g_Outpost[client].next)
	{
		strcopy(out, maxlen, "These listings were just sold.\nSee the next page.");
		return;
	}
	if (g_Outpost[client].item[0] != '\0')
	{
		char item[TITAN_SEARCH_LEN];
		Outpost_Searched(client, item, sizeof(item));
		Format(out, maxlen, "No open listing has\n%s.", item);
		return;
	}
	switch (g_Outpost[client].filter)
	{
		case Outpost_Mine: strcopy(out, maxlen, "You have no open listing.\nPost one on titan.tf/outpost.");
		case Outpost_Here: strcopy(out, maxlen, "Nobody on this server\nhas an open listing.");
		default: strcopy(out, maxlen, "There are no open listings.");
	}
}

public int Outpost_PanelHandler(Menu menu, MenuAction action, int client, int key)
{
	if (action != MenuAction_Select || !Items_IsHuman(client))
	{
		return 0;
	}
	if (key >= 1 && key <= g_Outpost[client].rows)
	{
		OutpostDetails_Open(client, g_sOutpostRows[client][key - 1]);
	}
	else if (key == OUTPOST_KEY_FILTER)
	{
		Outpost_FilterMenu(client);
	}
	else if (key == TITAN_MENU_KEY_NEXT && g_Outpost[client].next)
	{
		Outpost_Load(client, g_Outpost[client].page + 1);
	}
	else if (key == TITAN_MENU_KEY_BACK)
	{
		if (g_Outpost[client].page > 0)
		{
			Outpost_Load(client, g_Outpost[client].page - 1);
		}
		else if (CommandExists("sm_today"))
		{
			FakeClientCommand(client, "sm_today");
		}
	}
	return 0;
}

static void Outpost_FilterMenu(int client)
{
	Menu menu = new Menu(Outpost_FilterHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	TitanMenu_SetTitle(menu, "Outpost -> Filter");
	for (int i = 0; i < sizeof(g_sOutpostFilters); i++)
	{
		menu.AddItem("", g_sOutpostFilters[i]);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Outpost_FilterHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack && Items_IsHuman(client))
	{
		Outpost_Return(client);
	}
	else if (action == MenuAction_Select && Items_IsHuman(client))
	{
		Outpost_Browse(client, view_as<OutpostFilter>(item));
	}
	return 0;
}

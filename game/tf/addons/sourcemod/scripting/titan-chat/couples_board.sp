// titan-chat: built-in weddings (#764), the top couples board. `!couples` (and
// `!topcouples`) open a paged panel of 6 couples from
// GET /couples/top?page&size=6, in the order of the website's /couples board
// (score, then the oldest wedding), with the same Back / previous / next keys
// as the time played board (titan-players/playtime_board.sp). Back opens the
// player's own couple (`!couple`).

#define COUPLES_BOARD_PAGE_SIZE 6

static int g_iCouplesBoardPage[MAXPLAYERS + 1];

void CouplesBoard_Init()
{
	RegConsoleCmd("sm_couples", Command_CouplesBoard, "The top couples");
	RegConsoleCmd("sm_topcouples", Command_CouplesBoard, "The top couples");
}

void CouplesBoard_Reset(int client)
{
	g_iCouplesBoardPage[client] = 0;
}

public Action Command_CouplesBoard(int client, int args)
{
	if (Chat_IsHuman(client))
	{
		CouplesBoard_Open(client);
	}
	return Plugin_Handled;
}

/** The first page of the board. */
void CouplesBoard_Open(int client)
{
	g_iCouplesBoardPage[client] = 0;
	CouplesBoard_Fetch(client);
}

static void CouplesBoard_Fetch(int client)
{
	if (!g_bApi)
	{
		Chat_Reply(client, "Service temporarily unavailable.");
		return;
	}
	StringMap query = new StringMap();
	char page[8], size[8];
	IntToString(g_iCouplesBoardPage[client], page, sizeof(page));
	IntToString(COUPLES_BOARD_PAGE_SIZE, size, sizeof(size));
	query.SetString("page", page);
	query.SetString("size", size);
	Titan_ShowLoading(client, "Loading the top couples");
	Titan_LoadingRetry(client, CouplesBoard_Retry);
	TitanAPI_Get("/couples/top", query, CouplesBoard_OnPage, GetClientUserId(client), 60, 0, 60);
	delete query;
}

/** The name of partner `index` of a board row, sanitized. */
static void CouplesBoard_Partner(JSONArray partners, int index, char[] out, int maxlen)
{
	out[0] = '\0';
	if (partners == null || index >= partners.Length)
	{
		return;
	}
	JSONObject partner = view_as<JSONObject>(partners.Get(index));
	partner.GetString("name", out, maxlen);
	TitanAPI_SanitizeRemoteText(out, maxlen);
	delete partner;
}

static void CouplesBoard_Retry(int client, any data)
{
	CouplesBoard_Fetch(client);
}

public void CouplesBoard_OnPage(int status, JSON body, const char[] error, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	if (status != 200 || body == null)
	{
		Titan_LoadingFailed(client, "The top couples did not load.");
		return;
	}
	JSONObject obj = view_as<JSONObject>(body);
	bool hasMore = obj.GetBool("hasMore");
	JSONArray items = view_as<JSONArray>(obj.Get("items"));
	Panel panel = new Panel();
	Titan_PanelTitle(panel, "Top Couples\n \n");
	char line[192], first[COUPLE_NAME], second[COUPLE_NAME], score[16];
	int count = items == null ? 0 : items.Length;
	if (count > COUPLES_BOARD_PAGE_SIZE)
	{
		count = COUPLES_BOARD_PAGE_SIZE;
	}
	for (int i = 0; i < count; i++)
	{
		JSONObject row = view_as<JSONObject>(items.Get(i));
		JSONArray partners = view_as<JSONArray>(row.Get("partners"));
		CouplesBoard_Partner(partners, 0, first, sizeof(first));
		CouplesBoard_Partner(partners, 1, second, sizeof(second));
		delete partners;
		Titan_FormatNumber(row.GetInt("score"), score, sizeof(score));
		Format(line, sizeof(line), "#%d %s & %s  %s", row.GetInt("rank"), first, second, score);
		panel.DrawText(line);
		delete row;
	}
	delete items;
	if (count == 0)
	{
		panel.DrawText("No couples yet. Propose with !marry\n \n");
	}
	// Rows are text, not items: the Back / < / > / X keys stay on 7-10.
	for (int i = 0; i < COUPLES_BOARD_PAGE_SIZE; i++)
	{
		panel.DrawItem("", ITEMDRAW_NOTEXT);
	}
	panel.DrawItem("[Back]", ITEMDRAW_CONTROL);
	panel.DrawItem("[<]", g_iCouplesBoardPage[client] == 0 ? ITEMDRAW_DISABLED : ITEMDRAW_CONTROL);
	panel.DrawItem("[>]", hasMore ? ITEMDRAW_CONTROL : ITEMDRAW_DISABLED);
	panel.DrawItem("[X]", ITEMDRAW_CONTROL);
	panel.Send(client, Panel_CouplesBoard, MENU_TIME_FOREVER);
	delete panel;
}

public int Panel_CouplesBoard(Menu menu, MenuAction action, int client, int item)
{
	if (action != MenuAction_Select)
	{
		return 0;
	}
	switch (item)
	{
		case 7:
		{
			Couples_Fetch(client, COUPLE_AFTER_COUPLE);
		}
		case 8:
		{
			if (g_iCouplesBoardPage[client] > 0)
			{
				g_iCouplesBoardPage[client]--;
				CouplesBoard_Fetch(client);
			}
		}
		case 9:
		{
			g_iCouplesBoardPage[client]++;
			CouplesBoard_Fetch(client);
		}
	}
	return 0;
}

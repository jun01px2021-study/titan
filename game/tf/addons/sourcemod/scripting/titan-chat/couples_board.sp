// titan-chat: built-in weddings (#764), the top couples board. `!couples` (and
// `!topcouples`) open a paged panel of 6 couples from
// GET /couples/top?page&size=6, in the order of the website's /couples board
// (score, then the oldest wedding), with the keys of titan/menu.inc: 8 Back,
// 9 Next, 0 Exit. Back is the previous page, and from the first page the
// player's own couple (`!couple`) when the board was opened there.

#define COUPLES_BOARD_PAGE_SIZE 6

static int g_iCouplesBoardPage[MAXPLAYERS + 1];
static bool g_bCouplesBoardBack[MAXPLAYERS + 1]; // opened from the !couple menu

void CouplesBoard_Init()
{
	RegConsoleCmd("sm_couples", Command_CouplesBoard, "The top couples");
	RegConsoleCmd("sm_topcouples", Command_CouplesBoard, "The top couples");
}

void CouplesBoard_Reset(int client)
{
	g_iCouplesBoardPage[client] = 0;
	g_bCouplesBoardBack[client] = false;
}

public Action Command_CouplesBoard(int client, int args)
{
	if (Chat_IsHuman(client))
	{
		CouplesBoard_Open(client, false);
	}
	return Plugin_Handled;
}

/** The first page of the board. `back`: it has a Back to the !couple menu. */
void CouplesBoard_Open(int client, bool back)
{
	g_bCouplesBoardBack[client] = back;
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

/** "#12 Name & Name  1,234" in one menu line: two long names share the room that is left. */
static void CouplesBoard_Line(int rank, const char[] first, const char[] second, int points, char[] out, int maxlen)
{
	char names[COUPLE_NAME * 2 + 4], fitted[COUPLE_NAME * 2 + 4], one[COUPLE_NAME + 4], two[COUPLE_NAME + 4];
	char place[16], score[16];
	Format(place, sizeof(place), "#%d ", rank);
	Titan_FormatNumber(points, score, sizeof(score));
	int room = TITAN_MENU_WIDTH - strlen(place) - strlen(score) - 2;
	Format(names, sizeof(names), "%s & %s", first, second);
	TitanMenu_Fit(fitted, sizeof(fitted), names, room);
	if (!StrEqual(fitted, names))
	{
		TitanMenu_Fit(one, sizeof(one), first, (room - 3) / 2);
		TitanMenu_Fit(two, sizeof(two), second, (room - 3) / 2);
		Format(fitted, sizeof(fitted), "%s & %s", one, two);
	}
	Format(out, maxlen, "%s%s  %s", place, fitted, score);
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
	Panel panel = TitanMenu_Page("Top Couples");
	char line[192], first[COUPLE_NAME], second[COUPLE_NAME];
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
		CouplesBoard_Line(row.GetInt("rank"), first, second, row.GetInt("score"), line, sizeof(line));
		panel.DrawText(line);
		delete row;
	}
	delete items;
	if (count == 0)
	{
		panel.DrawText("No couples yet.");
		panel.DrawText("Propose with !marry (name).");
	}
	TitanMenu_PageEnd(panel, g_iCouplesBoardPage[client] > 0 || g_bCouplesBoardBack[client], hasMore);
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
		case TITAN_MENU_KEY_BACK:
		{
			if (g_iCouplesBoardPage[client] > 0)
			{
				g_iCouplesBoardPage[client]--;
				CouplesBoard_Fetch(client);
			}
			else
			{
				Couples_Fetch(client, COUPLE_AFTER_COUPLE);
			}
		}
		case TITAN_MENU_KEY_NEXT:
		{
			g_iCouplesBoardPage[client]++;
			CouplesBoard_Fetch(client);
		}
	}
	return 0;
}

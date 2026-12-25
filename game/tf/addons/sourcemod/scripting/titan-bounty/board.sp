// titan-bounty: the bounty board (legacy Command_Bounties / T_Bounties):
// open bounties grouped by target, biggest first, 6 per page, from
// `GET /bounties/top`. Keys: 7 new bounty, 8 previous, 9 next, 0 close. Each
// row fits one menu line, and a short page has no empty rows (titantf/titan#1915).

#define BOARD_PAGE_SIZE 6
/** Letters of a name that always stay. */
#define BOARD_NAME_MIN 8

static int s_Page[MAXPLAYERS + 1];

void Board_Init()
{
	static const char aliases[][] = { "sm_b", "sm_bounty", "sm_bounties", "sm_listbounties", "sm_topbounties" };
	for (int i = 0; i < sizeof(aliases); i++)
	{
		RegConsoleCmd(aliases[i], Command_Bounties, "Show the open bounties");
	}
}

public Action Command_Bounties(int client, int args)
{
	Action gate;
	if (!TitanArcade_Command(client, gate))
	{
		return gate;
	}
	if (Casino_IsHuman(client))
	{
		s_Page[client] = 0;
		Board_Load(client);
	}
	return Plugin_Handled;
}

void Board_Load(int client)
{
	if (!g_bApi)
	{
		Casino_Reply(client, "Bounties are temporarily unavailable. Please try again later.");
		return;
	}
	StringMap query = new StringMap();
	char value[16];
	IntToString(s_Page[client], value, sizeof(value));
	query.SetString("page", value);
	IntToString(BOARD_PAGE_SIZE, value, sizeof(value));
	query.SetString("limit", value);
	Titan_ShowLoading(client, "Loading bounties");
	Titan_LoadingRetry(client, Board_Retry);
	TitanAPI_Get("/bounties/top", query, Board_OnLoaded, GetClientUserId(client), 15, 0, 10);
	delete query;
}

static void Board_Retry(int client, any data)
{
	Board_Load(client);
}

/** "[#1] Player $1,250.50 (3h)": one line of the board; the name gets the room the rest leaves. */
static void Board_Line(int rank, const char[] name, int cents, int seconds, char[] out, int maxlen)
{
	char money[32], ago[16], place[16], fit[MAX_NAME_LENGTH];
	Titan_FormatCredits(cents, money, sizeof(money));
	if (seconds < 3600)
	{
		FormatEx(ago, sizeof(ago), "%dm", seconds > 0 ? seconds / 60 : 0);
	}
	else if (seconds < 86400)
	{
		FormatEx(ago, sizeof(ago), "%dh", seconds / 3600);
	}
	else
	{
		FormatEx(ago, sizeof(ago), "%dd", seconds / 86400);
	}
	FormatEx(place, sizeof(place), "[#%d]", rank);
	// Two spaces, and a space with the two brackets of the age.
	int width = TITAN_MENU_WIDTH - strlen(place) - strlen(money) - strlen(ago) - 5;
	TitanMenu_Fit(fit, sizeof(fit), name, width < BOARD_NAME_MIN ? BOARD_NAME_MIN : width);
	FormatEx(out, maxlen, "%s %s %s (%s)", place, fit, money, ago);
}

public void Board_OnLoaded(int httpStatus, JSON body, const char[] error, any userId)
{
	int client = GetClientOfUserId(userId);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	if (httpStatus != 200 || body == null)
	{
		Titan_LoadingFailed(client, "The bounties did not load.");
		return;
	}
	JSONObject root = view_as<JSONObject>(body);
	JSONArray items = view_as<JSONArray>(root.Get("items"));
	bool hasMore = root.GetBool("hasMore");
	Panel panel = new Panel();
	Titan_PanelTitle(panel, "Bounties\n \n");
	char name[MAX_NAME_LENGTH], line[160];
	int now = TitanAPI_Now();
	int shown = items.Length;
	for (int i = 0; i < shown; i++)
	{
		JSONObject item = view_as<JSONObject>(items.Get(i));
		item.GetString("name", name, sizeof(name));
		TitanAPI_SanitizeRemoteText(name, sizeof(name));
		Board_Line(item.GetInt("rank"), name, item.GetInt("totalCents"), now - item.GetInt("lastPlacedAt"), line, sizeof(line));
		panel.DrawText(line); // text, not a key: a row does nothing (#2029)
		delete item;
	}
	delete items;
	if (shown == 0 && s_Page[client] > 0)
	{
		panel.DrawText("There are no more bounties.");
	}
	else if (shown == 0)
	{
		panel.DrawText("No open bounties right now.");
		panel.DrawText("Press 7 to put one on a player.");
	}
	panel.DrawText(" ");
	panel.CurrentKey = BOARD_PAGE_SIZE + 1; // the keys below stay the same on a short page
	panel.DrawItem("[New Bounty]");
	panel.DrawItem("[<]", s_Page[client] == 0 ? ITEMDRAW_DISABLED : ITEMDRAW_CONTROL);
	panel.DrawItem("[>]", hasMore ? ITEMDRAW_CONTROL : ITEMDRAW_DISABLED);
	panel.DrawItem("[X]", ITEMDRAW_CONTROL);
	panel.Send(client, Board_Handler, MENU_TIME_FOREVER);
	delete panel;
}

public int Board_Handler(Menu menu, MenuAction action, int client, int key)
{
	if (action != MenuAction_Select)
	{
		return 0;
	}
	switch (key)
	{
		case 7:
		{
			Place_ShowTargets(client); // Back there returns to this page
		}
		case 8:
		{
			s_Page[client] = s_Page[client] > 0 ? s_Page[client] - 1 : 0;
			Board_Load(client);
		}
		case 9:
		{
			s_Page[client]++;
			Board_Load(client);
		}
		case 10:
		{
			s_Page[client] = 0;
		}
		default:
		{
			Board_Load(client);
		}
	}
	return 0;
}

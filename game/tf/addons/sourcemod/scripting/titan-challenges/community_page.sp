// titan-challenges: the page of the weekly community goal (titantf/titan#198,
// !challenges -> Community goal). Name, totals, your part and the time left come
// from community.sp. The reward and the top players are read from
// GET /challenges/community when a player opens the page, at most once a minute
// for the whole server. The page opens at once and fills in when they arrive; an
// older API without the route leaves the reward everyone gets and no list.

#define COMMUNITY_WEB_URL "https://titan.tf/contracts/community"
/** Seconds until the reward and the top players are asked for again. */
#define COMMUNITY_PAGE_KEEP 60
#define COMMUNITY_PAGE_TOP 5
#define COMMUNITY_PAGE_REWARDS 3
/** Bytes of the page text: a menu holds 512 with its path and options. */
#define COMMUNITY_PAGE_BYTES 360

char g_sPageWeek[32];       // the week the lines below are of
char g_sPageReward[COMMUNITY_PAGE_REWARDS][64];
int g_iPageRewards;
char g_sPageTopName[COMMUNITY_PAGE_TOP][64];
int g_iPageTopPoints[COMMUNITY_PAGE_TOP];
int g_iPageTopRank[COMMUNITY_PAGE_TOP];
int g_iPageTop;
int g_iPageAskedAt;
bool g_bPageOpen[MAXPLAYERS + 1];

void CommunityPage_ResetClient(int client)
{
	g_bPageOpen[client] = false;
}

void CommunityPage_Open(int client)
{
	CommunityPage_Draw(client);
	int now = GetTime();
	if (!g_bApi || !Community_Active() || now - g_iPageAskedAt < COMMUNITY_PAGE_KEEP)
	{
		return;
	}
	g_iPageAskedAt = now;
	TitanAPI_Get("/challenges/community", null, CommunityPage_OnLoaded, 0, 300);
}

public void CommunityPage_OnLoaded(int httpStatus, JSON body, const char[] error, any data)
{
	if (httpStatus != 200 || body == null)
	{
		return; // an older API: the page stays as it is
	}
	JSONObject root = view_as<JSONObject>(body);
	JSONObject week = root.HasKey("week") && !root.IsNull("week") ? view_as<JSONObject>(root.Get("week")) : null;
	if (week == null)
	{
		return;
	}
	week.GetString("id", g_sPageWeek, sizeof(g_sPageWeek));
	CommunityPage_ReadRewards(week);
	CommunityPage_ReadTop(week);
	delete week;

	static bool logged = false;
	if (!logged)
	{
		logged = true;
		LogMessage("Community goal page: loaded %d reward lines and %d top players (#198)", g_iPageRewards, g_iPageTop);
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_bPageOpen[client] && Challenges_IsHuman(client))
		{
			CommunityPage_Draw(client);
		}
	}
}

static void CommunityPage_ReadRewards(JSONObject week)
{
	g_iPageRewards = 0;
	JSONArray list = week.HasKey("rewards") ? view_as<JSONArray>(week.Get("rewards")) : null;
	for (int i = 0; list != null && i < list.Length && g_iPageRewards < COMMUNITY_PAGE_REWARDS; i++)
	{
		if (list.GetString(i, g_sPageReward[g_iPageRewards], sizeof(g_sPageReward[])))
		{
			TitanAPI_SanitizeRemoteText(g_sPageReward[g_iPageRewards], sizeof(g_sPageReward[]));
			g_iPageRewards++;
		}
	}
	delete list;
}

static void CommunityPage_ReadTop(JSONObject week)
{
	g_iPageTop = 0;
	JSONArray list = week.HasKey("top") ? view_as<JSONArray>(week.Get("top")) : null;
	for (int i = 0; list != null && i < list.Length && g_iPageTop < COMMUNITY_PAGE_TOP; i++)
	{
		JSONObject row = view_as<JSONObject>(list.Get(i));
		if (row == null)
		{
			continue;
		}
		row.GetString("name", g_sPageTopName[g_iPageTop], sizeof(g_sPageTopName[]));
		TitanAPI_SanitizeRemoteText(g_sPageTopName[g_iPageTop], sizeof(g_sPageTopName[]));
		g_iPageTopPoints[g_iPageTop] = row.GetInt("points");
		g_iPageTopRank[g_iPageTop] = row.GetInt("rank");
		g_iPageTop++;
		delete row;
	}
	delete list;
}

/** Adds one line under the page text; false, and nothing added, when the menu has no room for it. */
static bool CommunityPage_AddLine(char[] text, int maxlen, const char[] line)
{
	if (strlen(text) + strlen(line) + 1 >= maxlen)
	{
		return false;
	}
	StrCat(text, maxlen, "\n");
	StrCat(text, maxlen, line);
	return true;
}

/** What everyone who helps gets, then the best players of the week. */
static void CommunityPage_AddLoaded(char[] text, int maxlen)
{
	bool loaded = StrEqual(g_sPageWeek, g_sCommunityWeek);
	char line[96], name[64], points[16];
	if (!g_bOvertime) // the goal's own reward is paid by then
	{
		FormatEx(line, sizeof(line), "Reward: %s", loaded && g_iPageRewards > 0 ? g_sPageReward[0] : "Legendary chest");
		CommunityPage_AddLine(text, maxlen, line);
	}
	for (int i = 1; loaded && i < g_iPageRewards; i++)
	{
		CommunityPage_AddLine(text, maxlen, g_sPageReward[i]);
	}
	for (int i = 0; loaded && i < g_iPageTop; i++)
	{
		Objective_Number(g_iPageTopPoints[i], points, sizeof(points));
		// "1. " in front and a space before the points.
		TitanMenu_Fit(name, sizeof(name), g_sPageTopName[i], TITAN_MENU_WIDTH - strlen(points) - 4);
		FormatEx(line, sizeof(line), "%s%d. %s %s", i == 0 ? "Top players\n" : "", g_iPageTopRank[i], name, points);
		if (!CommunityPage_AddLine(text, maxlen, line))
		{
			return;
		}
	}
}

static void CommunityPage_Draw(int client)
{
	char about[COMMUNITY_PAGE_BYTES];
	Community_FormatAbout(client, about, sizeof(about));
	if (Community_Active())
	{
		CommunityPage_AddLoaded(about, sizeof(about));
	}
	Menu menu = new Menu(CommunityPage_Handler);
	TitanMenu_SetTitle(menu, "Campaign contracts -> Community", about);
	menu.AddItem("Web", "Open on titan.tf");
	menu.AddItem("Back", "Back to campaign contracts");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
	// Last: a new page ends the one before it, which closes this again.
	g_bPageOpen[client] = true;
}

public int CommunityPage_Handler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		g_bPageOpen[client] = false;
		char item[8];
		menu.GetItem(param, item, sizeof(item));
		if (StrEqual(item, "Web"))
		{
			Titan_ShowSite(client, "Community goal", COMMUNITY_WEB_URL);
		}
		else
		{
			Menus_Main(client);
		}
	}
	else if (action == MenuAction_Cancel)
	{
		g_bPageOpen[client] = false;
		if (param == MenuCancel_ExitBack)
		{
			Menus_Main(client);
		}
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

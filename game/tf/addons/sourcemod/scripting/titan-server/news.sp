// titan-server: `!news`, the updates (#1962). The ones shown in game now, from
// `GET /players/<steamId64>/news` (#341: with the website likes), or the plain
// `GET /news` (v1 alias; cached 5 min in titan-api) when that read fails. The
// last row opens the whole list on the website.
// Website text is sanitised (TitanAPI_SanitizeRemoteText). A link that is an
// `sm_` command runs only when it is a bare allow-listed command name (no
// arguments, no separators), never arbitrary console input; http(s) links open
// in the MOTD.
//
// The list shows each headline on one line (#145), under it the age and, for an
// item with a page on titan.tf, the
// like count on the website. Picking such an item opens its page: the full
// title, "Read it" and "Like" / "Unlike", the same like as the button on the
// site. Any other item opens its link, or prints its body in chat.

#define NEWS_CACHE_SECONDS 300
/** Served locally while this young (titan-api freshSeconds): no round trip. */
#define NEWS_FRESH_SECONDS 120
#define NEWS_ID_LEN 32
/** The row that opens the whole list on the website. */
#define NEWS_ALL "all"

static JSONArray s_NewsItems[MAXPLAYERS + 1];
/** userid the stored items were loaded for (a new player in the slot starts clean). */
static int s_NewsUser[MAXPLAYERS + 1];
/** The item whose page is on the player's screen ("": none). */
static char s_NewsOpen[MAXPLAYERS + 1][NEWS_ID_LEN];
/** userid of the player whose like is on its way in this slot (0: none). */
static int s_NewsLiking[MAXPLAYERS + 1];
static char s_NewsLikeId[MAXPLAYERS + 1][NEWS_ID_LEN];
/** First item of the list page the player picked from; a newly loaded list starts at 0. */
static int s_NewsFirst[MAXPLAYERS + 1];

void News_Init()
{
	RegConsoleCmd("sm_updates", Command_News, "Show the latest updates.");
	RegConsoleCmd("sm_new", Command_News, "Show the latest updates.");
	RegConsoleCmd("sm_news", Command_News, "Show the latest updates.");
	RegConsoleCmd("sm_newspaper", Command_News, "Show the latest updates.");
	RegConsoleCmd("sm_change", Command_News, "Show the latest updates.");
}

public Action Command_News(int client, int args)
{
	if (!Server_IsHuman(client))
	{
		return Plugin_Handled;
	}
	if (!g_bApi)
	{
		Titan_PrintToChat(client, "Updates do not work right now. Try again later.");
		return Plugin_Handled;
	}
	News_Load(client, 0);
	return Plugin_Handled;
}

static void News_Load(int client, any data)
{
	char steamId[32], path[96];
	if (!TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)) || steamId[0] == '\0')
	{
		News_LoadPlain(client);
		return;
	}
	News_Wait(client);
	// The player's own likes: always asked again, the copy is for an outage.
	FormatEx(path, sizeof(path), "/players/%s/news", steamId);
	TitanAPI_Get(path, null, News_OnLoaded, GetClientUserId(client) * 2 + 1, NEWS_CACHE_SECONDS);
}

/** The updates without likes. */
static void News_LoadPlain(int client)
{
	News_Wait(client);
	TitanAPI_Get("/news", null, News_OnLoaded, GetClientUserId(client) * 2, NEWS_CACHE_SECONDS, 0, NEWS_FRESH_SECONDS);
}

static void News_Wait(int client)
{
	Titan_ShowLoading(client, "Loading the updates");
	Titan_LoadingRetry(client, News_Load);
}

/** True for a bare `sm_<name>` command (the only console input news may trigger). */
static bool News_IsAllowedCommand(const char[] link)
{
	if (strncmp(link, "sm_", 3) != 0)
	{
		return false;
	}
	int len = strlen(link);
	if (len > 48)
	{
		return false;
	}
	for (int i = 3; i < len; i++)
	{
		int c = link[i];
		if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_'))
		{
			return false;
		}
	}
	return true;
}

/** `data`: userid * 2, plus 1 for the read with likes (falls back to `/news`). */
public void News_OnLoaded(int httpStatus, JSON body, const char[] error, any data)
{
	int request = data;
	int client = GetClientOfUserId(request / 2);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	if (httpStatus != 200 || body == null)
	{
		if (request % 2 == 1)
		{
			// The website is older than the likes, or down: the plain list may still open.
			News_LoadPlain(client);
			return;
		}
		Titan_LoadingFailed(client, "The updates did not load.");
		return;
	}
	JSONArray items = view_as<JSONArray>(view_as<JSONObject>(body).Get("items"));
	if (items == null)
	{
		items = new JSONArray();
	}
	delete s_NewsItems[client];
	s_NewsItems[client] = items;
	s_NewsUser[client] = GetClientUserId(client);
	s_NewsFirst[client] = 0;
	News_ShowList(client);
}

/** The stored items of this player, or null (loaded for another player of the slot). */
static JSONArray News_Items(int client)
{
	return s_NewsUser[client] == GetClientUserId(client) ? s_NewsItems[client] : null;
}

/** `id` of a stored item: `id` (read with likes) or `_id` (plain `/news`). */
static void News_IdOf(JSONObject item, char[] id, int maxlen)
{
	id[0] = '\0';
	if (item.HasKey("id"))
	{
		item.GetString("id", id, maxlen);
	}
	else if (item.HasKey("_id"))
	{
		item.GetString("_id", id, maxlen);
	}
}

/** The stored item with this id (new handle: caller deletes), or null. */
static JSONObject News_Find(int client, const char[] id)
{
	JSONArray items = News_Items(client);
	if (items == null || id[0] == '\0')
	{
		return null;
	}
	char other[NEWS_ID_LEN];
	for (int i = 0; i < items.Length; i++)
	{
		JSONObject item = view_as<JSONObject>(items.Get(i));
		if (item == null)
		{
			continue;
		}
		News_IdOf(item, other, sizeof(other));
		if (StrEqual(other, id))
		{
			return item;
		}
		delete item;
	}
	return null;
}

static bool News_Likeable(JSONObject item)
{
	return item.HasKey("likeable") && item.GetBool("likeable");
}

static bool News_Liked(JSONObject item)
{
	return item.HasKey("liked") && item.GetBool("liked");
}

static void News_Title(JSONObject item, char[] title, int maxlen)
{
	title[0] = '\0';
	item.GetString("title", title, maxlen);
	TitanAPI_SanitizeRemoteText(title, maxlen);
}

/** "3 hours ago · 5 likes" (likes only for an item with a website post). */
static void News_Meta(JSONObject item, char[] out, int maxlen)
{
	char iso[40], when[64];
	iso[0] = '\0';
	item.GetString("startsAt", iso, sizeof(iso));
	int then = Util_ParseIsoTime(iso);
	if (then > 0)
	{
		Titan_TimeAgo(then, g_bApi ? TitanAPI_Now() : GetTime(), when, sizeof(when));
	}
	else
	{
		strcopy(when, sizeof(when), "recently");
	}
	if (!News_Likeable(item))
	{
		strcopy(out, maxlen, when);
		return;
	}
	int likes = item.HasKey("likeCount") ? item.GetInt("likeCount") : 0;
	FormatEx(out, maxlen, "%s · %d %s", when, likes, likes == 1 ? "like" : "likes");
}

static void News_ShowList(int client)
{
	JSONArray items = News_Items(client);
	if (items == null)
	{
		Command_News(client, 0);
		return;
	}
	Menu menu = new Menu(News_MenuHandler, MENU_ACTIONS_DEFAULT);
	Titan_MenuTitle(menu, "Updates\n \n");
	char title[256], shown[256], meta[128], label[400], id[NEWS_ID_LEN];
	for (int i = 0; i < items.Length; i++)
	{
		JSONObject item = view_as<JSONObject>(items.Get(i));
		if (item == null)
		{
			continue;
		}
		News_Title(item, title, sizeof(title));
		News_Meta(item, meta, sizeof(meta));
		News_IdOf(item, id, sizeof(id));
		delete item;
		TitanMenu_Fit(shown, sizeof(shown), title);
		FormatEx(label, sizeof(label), FIT_NAME ... "\n   %s", shown, meta);
		menu.AddItem(id, label);
	}
	menu.AddItem(NEWS_ALL, "All updates");
	menu.ExitBackButton = true;
	Titan_FitMenu(menu, "news list");
	menu.DisplayAt(client, s_NewsFirst[client], MENU_TIME_FOREVER);
}

public int News_MenuHandler(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			char id[NEWS_ID_LEN];
			menu.GetItem(item, id, sizeof(id));
			s_NewsFirst[client] = menu.Selection;
			if (StrEqual(id, NEWS_ALL))
			{
				Titan_ShowSite(client, "Updates", "https://titan.tf/updates");
				News_ShowList(client);
				return 0;
			}
			JSONObject news = News_Find(client, id);
			if (news == null)
			{
				Command_News(client, 0);
			}
			else if (News_Likeable(news))
			{
				News_ShowItem(client, id);
			}
			else
			{
				News_Read(client, news);
			}
			delete news;
		}
		case MenuAction_Cancel:
		{
			if (item == MenuCancel_ExitBack)
			{
				FakeClientCommand(client, "sm_today");
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

/** Opens the item's link, or prints its body; then the list again, or the page of `id`. */
static void News_Read(int client, JSONObject item, const char[] id = "")
{
	char title[256], text[256], link[256];
	text[0] = link[0] = '\0';
	News_Title(item, title, sizeof(title));
	item.GetString("body", text, sizeof(text));
	item.GetString("link", link, sizeof(link));
	TitanAPI_SanitizeRemoteText(text, sizeof(text));
	if (link[0] == '\0' && text[0] != '\0')
	{
		Titan_PrintToChat(client, "%s", title);
		Titan_PrintPlain(client, "%s", text);
	}
	else if (News_IsAllowedCommand(link))
	{
		FakeClientCommand(client, "%s", link);
		Titan_PrintPlain(client, "\x0799CCFFType !news to open the updates again.");
		return;
	}
	else if (strncmp(link, "https://", 8) == 0 || strncmp(link, "http://", 7) == 0)
	{
		Titan_ShowSite(client, "Updates", link);
	}
	if (id[0] != '\0')
	{
		News_ShowItem(client, id);
		return;
	}
	News_ShowList(client);
}

/** An item's page: the full title, its age and likes, "Read it" and Like / Unlike. */
static void News_ShowItem(int client, const char[] id)
{
	JSONObject item = News_Find(client, id);
	if (item == null)
	{
		News_ShowList(client);
		return;
	}
	char title[300], meta[128];
	News_Title(item, title, sizeof(title));
	Titan_WrapText(title, title, sizeof(title));
	News_Meta(item, meta, sizeof(meta));
	bool liked = News_Liked(item);
	delete item;
	Menu menu = new Menu(News_ItemHandler, MENU_ACTIONS_DEFAULT);
	Titan_MenuTitle(menu, "%s\n \n%s%s", title, meta, liked ? "\nYou like this" : "");
	menu.AddItem("read", "Read it");
	if (s_NewsLiking[client] == GetClientUserId(client) && StrEqual(s_NewsLikeId[client], id))
	{
		menu.AddItem("like", "Saving...", ITEMDRAW_DISABLED);
	}
	else
	{
		menu.AddItem("like", liked ? "Unlike" : "Like");
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
	// After Display: it cancels the page that was open, which clears this.
	strcopy(s_NewsOpen[client], sizeof(s_NewsOpen[]), id);
}

public int News_ItemHandler(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			char choice[8], id[NEWS_ID_LEN];
			menu.GetItem(item, choice, sizeof(choice));
			strcopy(id, sizeof(id), s_NewsOpen[client]);
			s_NewsOpen[client][0] = '\0';
			JSONObject news = News_Find(client, id);
			if (news == null)
			{
				Command_News(client, 0);
			}
			else if (StrEqual(choice, "read"))
			{
				News_Read(client, news, id);
			}
			else
			{
				News_SendLike(client, id, !News_Liked(news));
			}
			delete news;
		}
		case MenuAction_Cancel:
		{
			s_NewsOpen[client][0] = '\0';
			if (item == MenuCancel_ExitBack)
			{
				News_ShowList(client);
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

static void News_SendLike(int client, const char[] id, bool liked)
{
	char steamId[32], path[128];
	if (s_NewsLiking[client] == GetClientUserId(client))
	{
		Titan_PrintToChat(client, "Your last like is still being saved.");
	}
	else if (!g_bApi || GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") != FeatureStatus_Available
		|| !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)) || steamId[0] == '\0')
	{
		Titan_PrintToChat(client, "Likes do not work right now. Try again later.");
	}
	else
	{
		s_NewsLiking[client] = GetClientUserId(client);
		strcopy(s_NewsLikeId[client], sizeof(s_NewsLikeId[]), id);
		FormatEx(path, sizeof(path), "/players/%s/news/%s/like", steamId, id);
		JSONObject body = new JSONObject();
		body.SetBool("liked", liked);
		TitanAPI_Post(path, body, News_OnLiked, GetClientUserId(client));
		delete body;
	}
	News_ShowItem(client, id);
}

public void News_OnLiked(int httpStatus, JSON body, const char[] error, any userId)
{
	int client = GetClientOfUserId(userId);
	if (client == 0)
	{
		return;
	}
	s_NewsLiking[client] = 0;
	if (!IsClientInGame(client))
	{
		return; // map change
	}
	if (httpStatus == 200 && body != null)
	{
		News_Saved(client, view_as<JSONObject>(body));
	}
	else if (httpStatus == 403)
	{
		Titan_PrintToChat(client, "Likes only work on official servers.");
	}
	else if (httpStatus == 404 || httpStatus == 409)
	{
		Titan_PrintToChat(client, "This update can no longer be liked.");
	}
	else
	{
		Titan_PrintToChat(client, "Your like was not saved. Try again later.");
	}
	// Only when the player still looks at this item: never over another menu.
	if (StrEqual(s_NewsOpen[client], s_NewsLikeId[client]))
	{
		News_ShowItem(client, s_NewsLikeId[client]);
	}
}

/** The saved like in the stored list (Get shares its data) and in chat. */
static void News_Saved(int client, JSONObject result)
{
	bool liked = News_Liked(result);
	int likes = result.HasKey("likeCount") ? result.GetInt("likeCount") : 0;
	JSONObject item = News_Find(client, s_NewsLikeId[client]);
	if (item != null)
	{
		item.SetBool("liked", liked);
		item.SetInt("likeCount", likes);
		delete item;
	}
	Titan_PrintToChat(client, "%s It has %d %s on the website now.",
		liked ? "You like this update." : "You no longer like this update.", likes, likes == 1 ? "like" : "likes");
}

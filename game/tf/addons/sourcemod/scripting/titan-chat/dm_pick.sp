// titan-chat: private messages (#1967): who the name after `!dm` means. The players on
// this server first, then the API (conversations, other servers, offline players). More
// than one, or a match inside a word, opens a menu: a message never goes to a guess.

/** The name shown for a player here. */
void Dm_NameOf(int client, char[] out, int maxlen)
{
	char names[3][MAX_NAME_LENGTH];
	Mentions_Names(client, names);
	strcopy(out, maxlen, names[0]);
}

static bool Dm_IsTarget(int client, int target)
{
	return target != client && Chat_IsHuman(target);
}

/** Players here whose whole name `text` starts with: the longest name wins. `rest`: where the message starts. */
int Dm_WholeNames(int client, const char[] text, int &rest, int found[MAXPLAYERS + 1])
{
	char names[3][MAX_NAME_LENGTH];
	int count = 0;
	int longest = 0;
	rest = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!Dm_IsTarget(client, i))
		{
			continue;
		}
		Mentions_Names(i, names);
		for (int n = 0; n < sizeof(names); n++)
		{
			int len = strlen(names[n]);
			int at = Dm_AfterName(text, names[n]);
			if (at < 0 || len < longest)
			{
				continue;
			}
			if (len > longest)
			{
				longest = len;
				count = 0;
				rest = at;
			}
			if (count == 0 || found[count - 1] != i)
			{
				found[count++] = i;
			}
		}
	}
	return count;
}

/** Players here with `part` in a name; only those with exactly that name when there are any. `fit`: the best match. */
int Dm_PartNames(int client, const char[] part, bool ends, int found[MAXPLAYERS + 1], DmFit &fit)
{
	char names[3][MAX_NAME_LENGTH];
	int count = 0;
	fit = DmFit_None;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!Dm_IsTarget(client, i))
		{
			continue;
		}
		Mentions_Names(i, names);
		DmFit best = DmFit_None;
		for (int n = 0; n < sizeof(names); n++)
		{
			DmFit one = Dm_Fit(names[n], part, ends);
			best = one > best ? one : best;
		}
		if (best == DmFit_None || (fit == DmFit_Whole && best != DmFit_Whole))
		{
			continue;
		}
		if (best == DmFit_Whole && fit != DmFit_Whole)
		{
			count = 0;
		}
		fit = best > fit ? best : fit;
		found[count++] = i;
	}
	return count;
}

/**
 * Whom the text after `!dm` means: a name in quotes, the whole name of a player
 * here, "#userid", or the first words when they are part of a name. Players here
 * first, then the API (conversations, other servers, offline players). More than
 * one, or a match inside a word, opens a menu: a message never goes to a guess.
 */
void Dm_Pick(int client, const char[] line)
{
	char name[DM_NAME_LEN];
	int found[MAXPLAYERS + 1];
	DmFit fit = DmFit_Whole;
	int count;
	int at = Dm_QuotedName(line, name, sizeof(name));
	if (at >= 0)
	{
		count = Dm_PartNames(client, name, false, found, fit);
	}
	else
	{
		count = Dm_WholeNames(client, line, at, found);
		if (count == 0)
		{
			at = Dm_FirstWords(line, 1, name, sizeof(name));
			if (name[0] == '#' && StringToInt(name[1]) > 0)
			{
				fit = DmFit_Whole;
				found[0] = GetClientOfUserId(StringToInt(name[1]));
				count = Dm_IsTarget(client, found[0]) ? 1 : 0;
			}
			else
			{
				count = Dm_PartNames(client, name, false, found, fit);
				count = Dm_MoreWords(client, line, name, sizeof(name), at, found, count, fit);
			}
		}
	}
	if (count == 0)
	{
		Titan_Utf8Clean(name);
		Dm_Find(client, name, line[at]);
		return;
	}
	if (count == 1 && fit >= DmFit_Word)
	{
		char steamId[DM_STEAMID_LEN];
		Dm_NameOf(found[0], name, sizeof(name));
		if (!TitanAPI_GetSteamId64(found[0], steamId, sizeof(steamId)))
		{
			Chat_Reply(client, "%s is still joining. Nothing was sent, try again in a moment.", name);
			return;
		}
		Dm_To(client, steamId, name, line[at]);
		return;
	}
	DmMenu_Pick(client, found, count, line[at]);
}

/** Takes in the next words of `line` while they still name somebody: "big joe hi" means Big Joe, not Big Bob. */
static int Dm_MoreWords(int client, const char[] line, char[] name, int maxlen, int &at, int found[MAXPLAYERS + 1], int count, DmFit &fit)
{
	char longer[DM_NAME_LEN];
	int more[MAXPLAYERS + 1];
	DmFit better;
	for (int words = 2; count > 0 && words <= DM_NAME_WORDS; words++)
	{
		int next = Dm_FirstWords(line, words, longer, sizeof(longer));
		if (next < 0)
		{
			break;
		}
		int left = Dm_PartNames(client, longer, true, more, better);
		if (left == 0)
		{
			break;
		}
		strcopy(name, maxlen, longer);
		at = next;
		count = left;
		fit = better;
		found = more;
	}
	return count;
}

/** Asks the API who `name` is; `message` is sent to them, or "" opens the conversation. */
void Dm_Find(int client, const char[] name, const char[] message)
{
	char steamId[DM_STEAMID_LEN], path[96];
	if (!g_bApi || !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		Chat_Reply(client, "Private messages do not work right now. Nothing was sent.");
		return;
	}
	if (message[0] == '\0')
	{
		strcopy(g_Dm[client].query, sizeof(DmState::query), name);
		Titan_ShowLoading(client, "Looking for the player");
		Titan_LoadingRetry(client, Dm_FindRetry);
	}
	// Each search carries its own message: a second one never drops the first.
	StringMap job = new StringMap();
	job.SetValue("user", GetClientUserId(client));
	job.SetString("query", name);
	job.SetString("text", message);
	StringMap query = new StringMap();
	query.SetString("q", name);
	FormatEx(path, sizeof(path), "/players/%s/messages/find", steamId);
	TitanAPI_Get(path, query, Dm_OnFound, job);
	delete query;
}

static void Dm_FindRetry(int client, any data)
{
	char name[DM_NAME_LEN];
	strcopy(name, sizeof(name), g_Dm[client].query);
	Dm_Find(client, name, "");
}

public void Dm_OnFound(int status, JSON body, const char[] error, any data)
{
	char typed[DM_NAME_LEN], text[DM_TEXT_LEN];
	int user;
	StringMap job = view_as<StringMap>(data);
	job.GetValue("user", user);
	job.GetString("query", typed, sizeof(typed));
	job.GetString("text", text, sizeof(text));
	delete job;
	int client = GetClientOfUserId(user);
	if (!Chat_IsHuman(client))
	{
		return;
	}
	bool sends = text[0] != '\0';
	if (!sends && (!StrEqual(typed, g_Dm[client].query) || !Titan_HideLoading(client)))
	{
		return; // the player looks at something else by now
	}
	if (status != 200 || body == null)
	{
		if (sends)
		{
			Chat_Reply(client, "The players did not load, so nothing was sent. Try again in a moment.");
		}
		else
		{
			Titan_LoadingFailed(client, "The players did not load.");
		}
		return;
	}
	JSONObject answer = view_as<JSONObject>(body);
	JSONArray items = view_as<JSONArray>(answer.Get("items"));
	char match[DM_STEAMID_LEN];
	if (items == null || items.Length == 0)
	{
		Chat_Reply(client, "There is no player \"%s\". Nothing was sent. Put a name with spaces in quotes: %s!dm \"Big Joe\" hi%s.",
			typed, C_BLUE, C_WHITE);
	}
	else if (answer.IsNull("match") || !answer.GetString("match", match, sizeof(match)))
	{
		DmMenu_PickFound(client, items, text);
	}
	else
	{
		char name[DM_NAME_LEN];
		Dm_FoundName(items, match, name, sizeof(name));
		Dm_To(client, match, name, text);
	}
	delete items;
}

static void Dm_FoundName(JSONArray items, const char[] match, char[] name, int maxlen)
{
	char steamId[DM_STEAMID_LEN];
	strcopy(name, maxlen, match);
	for (int i = 0; i < items.Length; i++)
	{
		JSONObject item = view_as<JSONObject>(items.Get(i));
		if (item.GetString("steamId", steamId, sizeof(steamId)) && StrEqual(steamId, match))
		{
			item.GetString("name", name, maxlen);
			TitanAPI_SanitizeRemoteText(name, maxlen);
		}
		delete item;
	}
}

/* ------------------------ players and the search --------------------------- */

static void DmMenu_AddPlayer(Menu menu, int target)
{
	char steamId[DM_STEAMID_LEN], name[DM_NAME_LEN], shown[DM_SHOWN_LEN];
	if (TitanAPI_GetSteamId64(target, steamId, sizeof(steamId)))
	{
		Dm_NameOf(target, name, sizeof(name));
		TitanMenu_Fit(shown, sizeof(shown), name);
		menu.AddItem(steamId, shown);
	}
}

void DmMenu_Players(int client)
{
	Menu menu = new Menu(DmMenu_PickHandler);
	Titan_MenuTitle(menu, "Private messages\nPlayers on this server");
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i != client && Chat_IsHuman(i))
		{
			DmMenu_AddPlayer(menu, i);
		}
	}
	DmMenu_ShowPick(client, menu, "");
}

/** Several players here fit the typed name: the writer says who is meant. */
void DmMenu_Pick(int client, const int[] found, int count, const char[] message)
{
	Menu menu = new Menu(DmMenu_PickHandler);
	Titan_MenuTitle(menu, message[0] != '\0' ? "Who do you mean?\nYour message goes to the player you pick" : "Who do you mean?");
	for (int i = 0; i < count; i++)
	{
		DmMenu_AddPlayer(menu, found[i]);
	}
	DmMenu_ShowPick(client, menu, message);
}

/** The same for the players the API found. */
void DmMenu_PickFound(int client, JSONArray items, const char[] message)
{
	char steamId[DM_STEAMID_LEN], name[DM_NAME_LEN], shown[DM_SHOWN_LEN];
	Menu menu = new Menu(DmMenu_PickHandler);
	Titan_MenuTitle(menu, message[0] != '\0' ? "Who do you mean?\nYour message goes to the player you pick" : "Who do you mean?");
	for (int i = 0; i < items.Length; i++)
	{
		JSONObject item = view_as<JSONObject>(items.Get(i));
		item.GetString("steamId", steamId, sizeof(steamId));
		item.GetString("name", name, sizeof(name));
		delete item;
		TitanAPI_SanitizeRemoteText(name, sizeof(name));
		TitanMenu_Fit(shown, sizeof(shown), name);
		menu.AddItem(steamId, shown);
	}
	DmMenu_ShowPick(client, menu, message);
}

static void DmMenu_ShowPick(int client, Menu menu, const char[] message)
{
	Titan_ResetLoading(client);
	if (menu.ItemCount == 0)
	{
		delete menu;
		Chat_Reply(client, message[0] != '\0' ? "They are still joining. Nothing was sent, try again in a moment." : "No other player is on this server.");
		return;
	}
	menu.ExitBackButton = true;
	// The menu it covers may be another pick: that one says its message was not sent.
	menu.Display(client, MENU_TIME_FOREVER);
	strcopy(g_Dm[client].pending, sizeof(DmState::pending), message);
}

public int DmMenu_PickHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
		return 0;
	}
	if ((action != MenuAction_Select && action != MenuAction_Cancel) || !Chat_IsHuman(client))
	{
		return 0;
	}
	char message[DM_TEXT_LEN];
	strcopy(message, sizeof(message), g_Dm[client].pending);
	g_Dm[client].pending[0] = '\0';
	if (action == MenuAction_Select)
	{
		char steamId[DM_STEAMID_LEN], name[DM_NAME_LEN];
		int style;
		menu.GetItem(item, steamId, sizeof(steamId), style, name, sizeof(name));
		Dm_To(client, steamId, name, message);
		return 0;
	}
	if (message[0] != '\0')
	{
		Chat_Reply(client, "You picked nobody, so your message was not sent.");
	}
	if (item == MenuCancel_ExitBack)
	{
		DmMenu_List(client);
	}
	return 0;
}

void DmMenu_Search(int client)
{
	if (!DmMenu_Listen(client, DmMode_Search))
	{
		Chat_Reply(client, "Another menu waits for your next chat line. Type %s!dm <player>%s instead.", C_BLUE, C_WHITE);
		return;
	}
	Panel panel = TitanMenu_Page("Private messages -> Find");
	panel.DrawText("Type a name or a SteamID in chat.\nNobody else sees it.");
	TitanMenu_PageEnd(panel, true, false);
	DmMenu_Send(client, panel, DmMenu_SearchHandler);
}

public int DmMenu_SearchHandler(Menu menu, MenuAction action, int client, int key)
{
	if (!Chat_IsHuman(client) || (action != MenuAction_Select && action != MenuAction_Cancel))
	{
		return 0;
	}
	if (g_Dm[client].mode == DmMode_Search)
	{
		DmMenu_StopListening(client);
	}
	if (action == MenuAction_Select && key == TITAN_MENU_KEY_BACK)
	{
		DmMenu_List(client);
	}
	return 0;
}

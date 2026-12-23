// titan-players: the players ranked around you on the XP board (#156).
// `!around` / `!near` read GET /leaderboards/players?around=<steamId64>&size=10:
// up to 5 players above you, you, and the rest below. The rows are
// information only; the panel has a close key.

#define AROUND_SIZE 10

static float g_fAroundLast[MAXPLAYERS + 1];

void Around_Init()
{
	RegConsoleCmd("sm_around", Command_Around, "Show the players ranked around you");
	RegConsoleCmd("sm_near", Command_Around, "Show the players ranked around you");
}

void Around_OnDisconnect(int client)
{
	g_fAroundLast[client] = 0.0;
}

static bool Around_Cooldown(int client)
{
	float since = GetEngineTime() - g_fAroundLast[client];
	if (g_fAroundLast[client] > 0.0 && since < FUN_COMMAND_COOLDOWN)
	{
		Players_Reply(client, "You can only do this again in %.1f seconds.", FUN_COMMAND_COOLDOWN - since);
		return true;
	}
	g_fAroundLast[client] = GetEngineTime();
	return false;
}

public Action Command_Around(int client, int args)
{
	if (Players_IsHuman(client) && !Around_Cooldown(client))
	{
		Around_Fetch(client, 0);
	}
	return Plugin_Handled;
}

static void Around_Fetch(int client, any data)
{
	char steamId[24], size[8];
	if (!g_bApi || !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		Players_Reply(client, "Service temporarily unavailable.");
		return;
	}
	IntToString(AROUND_SIZE, size, sizeof(size));
	StringMap query = new StringMap();
	query.SetString("around", steamId);
	query.SetString("size", size);
	Titan_ShowLoading(client, "Loading the leaderboard");
	Titan_LoadingRetry(client, Around_Fetch);
	TitanAPI_Get("/leaderboards/players", query, OnAround, GetClientUserId(client));
	delete query;
}

public void OnAround(int status, JSON body, const char[] error, any userid)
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
	int count = items == null ? 0 : items.Length;
	if (count == 0)
	{
		delete items;
		Players_Reply(client, "You are not on the leaderboard yet. Earn some XP and try again.");
		return;
	}
	char own[24];
	if (!TitanAPI_GetSteamId64(client, own, sizeof(own)))
	{
		own[0] = '\0';
	}
	Panel panel = new Panel();
	Titan_PanelTitle(panel, "Players Ranked Around You\n \n");
	char line[192], name[MAX_NAME_LENGTH], steamId[24], place[16], level[TITAN_LEVEL_TEXT];
	for (int i = 0; i < count && i < AROUND_SIZE; i++)
	{
		JSONObject row = view_as<JSONObject>(items.Get(i));
		row.GetString("name", name, sizeof(name));
		TitanAPI_SanitizeRemoteText(name, sizeof(name));
		row.GetString("steamId", steamId, sizeof(steamId));
		Titan_FormatNumber(row.GetInt("rank"), place, sizeof(place));
		// `rebirths` is absent for a player without one.
		TitanLevel_Format(row.GetInt("level"), row.HasKey("rebirths") ? row.GetInt("rebirths") : 0, level, sizeof(level));
		bool you = own[0] != '\0' && StrEqual(steamId, own);
		Format(line, sizeof(line), "#%s %s  Lv %s%s", place, name, level, you ? "  (you)" : "");
		panel.DrawText(line);
		delete row;
	}
	delete items;
	panel.DrawText(" ");
	// The close key sits on 0 like the other leaderboard panels.
	for (int i = 0; i < 9; i++)
	{
		panel.DrawItem("", ITEMDRAW_NOTEXT);
	}
	panel.DrawItem("[X]", ITEMDRAW_CONTROL);
	panel.Send(client, Panel_Around, MENU_TIME_FOREVER);
	delete panel;
}

public int Panel_Around(Menu menu, MenuAction action, int client, int item)
{
	return 0;
}

// titan-items: item styles in game (#1678), like the styles of a TF2 cosmetic.
// "Style" in the inspect panel, only on a copy that offers one. With one style
// the key names the other choice and one press picks it (#2029); with more it
// lists the choices: "Level hidden" or "Show level" on a title or medal with a real level
// behind it, moving or still colours, an Unusual effect or none. The pick goes
// to the game route POST /style {steamId, itemId, style, on}: the server checks
// the copy and saves the choice on it, so it stays through trades, map changes
// and other servers. It is free and can be changed back at any time.
// The profile and loadout are then read again: titan-hud draws the title over
// the head as picked ("Architect Lv 5" comes with the title's name).
// The rules without game state are in style-pure.sp.

#define STYLE_ROUTE "/style"

/** The copy whose choice is being saved ("" = none): one request at a time. */
static char s_StyleItem[MAXPLAYERS + 1][ITEM_ID_LEN];
/** When it was sent: a request that never answers does not lock the menu. */
static float s_StyleSentAt[MAXPLAYERS + 1];
#define STYLE_BUSY_SECONDS 15.0

void Style_OnClientDisconnect(int client)
{
	s_StyleItem[client][0] = '\0';
	s_StyleSentAt[client] = 0.0;
}

/** The `styles` rows of an item detail or a POST /style answer, packed; "" when it offers none. */
void Style_FromJson(JSONObject obj, char[] pack, int maxlen)
{
	pack[0] = '\0';
	if (obj == null || !obj.HasKey("styles"))
	{
		return;
	}
	JSONArray rows = view_as<JSONArray>(obj.Get("styles"));
	if (rows == null)
	{
		return;
	}
	char id[STYLE_ID_LEN], off[STYLE_WORDS_LEN], on[STYLE_WORDS_LEN];
	for (int i = 0; i < rows.Length && i < STYLE_ROWS_MAX; i++)
	{
		JSONObject row = view_as<JSONObject>(rows.Get(i));
		if (row == null)
		{
			continue;
		}
		JSONArray choices = row.HasKey("choices") ? view_as<JSONArray>(row.Get("choices")) : null;
		if (choices != null && choices.Length == 2 && row.GetString("id", id, sizeof(id))
			&& choices.GetString(0, off, sizeof(off)) && choices.GetString(1, on, sizeof(on)))
		{
			TitanAPI_SanitizeRemoteText(off, sizeof(off));
			TitanAPI_SanitizeRemoteText(on, sizeof(on));
			Style_Pack(pack, maxlen, id, off, on, row.GetBool("on"));
		}
		delete choices;
		delete row;
	}
	delete rows;
}

/** The one style of the selected item with its two choices; false when it offers none or several. */
static bool Style_Only(int client, char[] id, int idLen, char words[2][STYLE_WORDS_LEN], bool &isOn)
{
	if (!Style_Row(g_Selected[client].styles, 0, id, idLen, words[0], sizeof(words[]), words[1], sizeof(words[]), isOn))
	{
		return false;
	}
	char next[STYLE_ID_LEN], unused[STYLE_WORDS_LEN];
	bool ignored;
	return !Style_Row(g_Selected[client].styles, 1, next, sizeof(next), unused, sizeof(unused), unused, sizeof(unused), ignored);
}

/** Key of the inspect panel: "Style: <the other choice>" for one style, "Style" for more, "" for none. */
void Style_KeyText(int client, char[] out, int maxlen)
{
	char id[STYLE_ID_LEN], words[2][STYLE_WORDS_LEN];
	bool isOn;
	if (g_Selected[client].styles[0] == '\0')
	{
		out[0] = '\0';
	}
	else if (Style_Only(client, id, sizeof(id), words, isOn))
	{
		FormatEx(out, maxlen, "Style: %s", words[isOn ? 0 : 1]);
	}
	else
	{
		strcopy(out, maxlen, "Style");
	}
}

/** Pick the other choice of the only style; false when the item has several (Style_Menu lists them). */
bool Style_Switch(int client)
{
	char id[STYLE_ID_LEN], words[2][STYLE_WORDS_LEN];
	bool isOn;
	if (!Style_Only(client, id, sizeof(id), words, isOn))
	{
		return false;
	}
	Style_Send(client, g_Selected[client].inventoryId, id, !isOn);
	return true;
}

/** The styles of the selected item; the choice that is on cannot be picked again. */
void Style_Menu(int client)
{
	char id[STYLE_ID_LEN], words[2][STYLE_WORDS_LEN];
	bool isOn;
	Menu menu = new Menu(Style_MenuHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	char name[ITEM_NAME_LEN];
	strcopy(name, sizeof(name), g_Selected[client].name);
	Titan_RemoveHexColors(name, sizeof(name));
	Titan_MenuTitle(menu, "Style of " ... FIT_NAME ... "\nFree, and you can change it back.", name);
	char info[STYLE_ID_LEN + ITEM_ID_LEN + 4], row[STYLE_WORDS_LEN + 16], next[STYLE_ID_LEN], unused[STYLE_WORDS_LEN];
	int count = 0;
	while (Style_Row(g_Selected[client].styles, count, id, sizeof(id), words[0], sizeof(words[]), words[1], sizeof(words[]), isOn))
	{
		count++;
		bool ignored;
		bool more = Style_Row(g_Selected[client].styles, count, next, sizeof(next), unused, sizeof(unused), unused, sizeof(unused), ignored);
		for (int choice = 0; choice < 2; choice++)
		{
			bool now = (choice == 1) == isOn;
			// An empty line between two styles.
			FormatEx(row, sizeof(row), "%s%s%s", words[choice], now ? " (now)" : "", choice == 1 && more ? "\n " : "");
			Style_Info(id, choice == 1, g_Selected[client].inventoryId, info, sizeof(info));
			menu.AddItem(info, row, now ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
		}
	}
	if (count == 0)
	{
		delete menu;
		PrintToChat(client, "%s This item has no other style.", CHAT_TAG);
		Inspect_Panel(client);
		return;
	}
	menu.ExitBackButton = true;
	Titan_FitMenu(menu, "item style");
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Style_MenuHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack && Items_IsHuman(client))
	{
		Inspect_Panel(client);
	}
	else if (action == MenuAction_Select && Items_IsHuman(client))
	{
		char info[STYLE_ID_LEN + ITEM_ID_LEN + 4], style[STYLE_ID_LEN], inventoryId[ITEM_ID_LEN];
		bool on;
		menu.GetItem(item, info, sizeof(info));
		if (Style_ReadInfo(info, style, sizeof(style), on, inventoryId, sizeof(inventoryId)))
		{
			Style_Send(client, inventoryId, style, on);
		}
	}
	return 0;
}

/** POST /style: turn `style` of the copy on or off; the answer arrives in Style_OnSaved. */
static void Style_Send(int client, const char[] inventoryId, const char[] style, bool on)
{
	if (s_StyleItem[client][0] != '\0' && GetEngineTime() - s_StyleSentAt[client] < STYLE_BUSY_SECONDS)
	{
		PrintToChat(client, "%s Your last choice is still being saved.", CHAT_TAG);
		Inspect_Panel(client);
		return;
	}
	char steamId[24];
	if (!g_bApi || GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") != FeatureStatus_Available
		|| !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		Items_Unavailable(client);
		Inspect_Panel(client);
		return;
	}
	strcopy(s_StyleItem[client], sizeof(s_StyleItem[]), inventoryId);
	s_StyleSentAt[client] = GetEngineTime();
	JSONObject body = new JSONObject();
	body.SetString("steamId", steamId);
	body.SetString("itemId", inventoryId);
	body.SetString("style", style);
	body.SetBool("on", on);
	TitanAPI_Post(STYLE_ROUTE, body, Style_OnSaved, GetClientUserId(client));
	delete body;
	Items_Loading(client);
}

public void Style_OnSaved(int status, JSON body, const char[] error, any data)
{
	int client = GetClientOfUserId(data);
	if (client == 0)
	{
		return;
	}
	char inventoryId[ITEM_ID_LEN];
	strcopy(inventoryId, sizeof(inventoryId), s_StyleItem[client]);
	s_StyleItem[client][0] = '\0';
	bool waiting = Titan_HideLoading(client);
	if (status < 200 || status >= 300 || body == null)
	{
		char reason[192];
		Paint_ErrorText(body, reason, sizeof(reason));
		if (status == 0 || reason[0] == '\0')
		{
			PrintToChat(client, "%s Could not change the style right now. Please try again later.", CHAT_TAG);
		}
		else
		{
			PrintToChat(client, "%s Could not change the style: %s", CHAT_TAG, reason);
		}
		LogMessage("Style: %L could not change the style of %s (HTTP %d)", client, inventoryId, status);
		// The server may have saved it, or the copy is gone: the next look reads it again.
		InvCache_ForgetDetail(client, inventoryId);
		if (waiting && StrEqual(g_Selected[client].inventoryId, inventoryId))
		{
			Inspect_Panel(client);
		}
		return;
	}
	JSONObject answer = view_as<JSONObject>(body);
	char message[192], name[ITEM_NAME_LEN];
	if (!answer.HasKey("message") || !answer.GetString("message", message, sizeof(message)))
	{
		message = "Style saved.";
	}
	if (!answer.HasKey("name") || !answer.GetString("name", name, sizeof(name)))
	{
		name[0] = '\0';
	}
	TitanAPI_SanitizeRemoteText(message, sizeof(message));
	TitanAPI_SanitizeRemoteText(name, sizeof(name));
	PrintToChat(client, "%s %s", CHAT_TAG, message);
	LogMessage("Style: %L changed the style of %s: now \"%s\"", client, inventoryId, name);
	// The title over the head follows the profile; the cached detail is old.
	TitanAPI_RefreshPlayer(client, "loadout,profile,inventory");
	InvCache_Invalidate(client);
	InvCache_ForgetDetail(client, inventoryId);
	if (StrEqual(g_Selected[client].inventoryId, inventoryId))
	{
		Style_FromJson(answer, g_Selected[client].styles, STYLE_PACK_LEN);
		char id[STYLE_ID_LEN], words[2][STYLE_WORDS_LEN];
		bool isOn;
		if (!waiting)
		{
			return;
		}
		if (!Style_Only(client, id, sizeof(id), words, isOn))
		{
			Style_Menu(client); // more styles to pick
			return;
		}
		Inspect_Panel(client);
		// The name and text may follow the style: read behind the panel, which is redrawn on a change.
		Inspect_Fetch(client, inventoryId, INSPECT_BEHIND, GetClientUserId(client), GetEngineTime());
	}
}

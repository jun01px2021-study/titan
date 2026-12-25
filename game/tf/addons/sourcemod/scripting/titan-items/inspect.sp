// titan-items: the item inspect panel (legacy titan/item/inventory/inspect.sp).
// One inventory row comes from GET /players/:id/inventory/:inventoryId. The
// panel keys are mapped to actions while it is drawn, so the buttons always do
// what they say (the legacy panel and its callback disagreed for some types):
// titan-items/inspect_panel.sp draws it and answers its keys.

/** Inspect_Fetch modes. */
#define INSPECT_WAIT 0         // a player waits: then the panel
#define INSPECT_BEHIND 1       // the panel shows cached data: refresh it behind
#define INSPECT_BEHIND_LAST 2  // the same, after an item moved during the first read (no third read)
#define INSPECT_SELL 3         // a player waits: then the sell panel

/** The item (inventory row or item id) a player waits for: Inspect_Retry. */
static char s_InspectAsked[MAXPLAYERS + 1][ITEM_ID_LEN];

/**
 * Open the inspect panel of an owned inventory row. From memory at once when
 * the row or its detail is cached (titan-items/invcache.sp); the detail
 * (description, level, sell price) is then read behind and the panel redrawn
 * only if it is still open and changed.
 */
void Inspect_Open(int client, const char[] inventoryId)
{
	float startedAt = GetEngineTime();
	char path[128];
	if (!Inspect_Path(client, inventoryId, path, sizeof(path)))
	{
		Items_Unavailable(client);
		return;
	}
	SelectedItem item;
	bool fresh;
	if (!Inspect_FromCache(client, inventoryId, item, fresh))
	{
		strcopy(s_InspectAsked[client], sizeof(s_InspectAsked[]), inventoryId);
		Items_Loading(client);
		Titan_LoadingRetry(client, Inspect_Retry, false);
		Inspect_Fetch(client, inventoryId, INSPECT_WAIT, Items_RequestData(client), startedAt);
		return;
	}
	Items_RequestData(client); // a panel still awaited from the API no longer opens
	Titan_ResetLoading(client);
	g_Selected[client] = item;
	if (item.detailed)
	{
		Preview_Show(client); // a backpack row has no description yet: previewed when the detail lands (#1149)
	}
	Inspect_Panel(client);
	TitanPerf_Log("inspect", "cache", startedAt);
	if (!fresh)
	{
		Inspect_Fetch(client, inventoryId, INSPECT_BEHIND, GetClientUserId(client), startedAt);
	}
}

static bool Inspect_Path(int client, const char[] inventoryId, char[] path, int maxlen)
{
	char suffix[64];
	Format(suffix, sizeof(suffix), "/inventory/%s", inventoryId);
	return Items_PlayerPath(client, suffix, path, maxlen);
}

/** GET one inventory row; `token`: Items_RequestData for a waiting player, else the userid. */
void Inspect_Fetch(int client, const char[] inventoryId, int mode, int token, float startedAt)
{
	char path[128];
	if (!Inspect_Path(client, inventoryId, path, sizeof(path)))
	{
		return;
	}
	DataPack pack = new DataPack();
	pack.WriteCell(mode);
	pack.WriteCell(token);
	pack.WriteCell(InvCache_Epoch(client));
	pack.WriteFloat(startedAt);
	pack.WriteString(inventoryId);
	TitanAPI_Get(path, null, Inspect_OnDetail, pack);
}

/** The cached detail of the row, else its backpack row (no description yet); false when neither. */
bool Inspect_FromCache(int client, const char[] inventoryId, SelectedItem item, bool &fresh)
{
	JSON detail = InvCache_GetDetail(client, inventoryId, fresh);
	if (detail != null)
	{
		Inspect_Fill(view_as<JSONObject>(detail), item);
		delete detail;
		return true;
	}
	fresh = false;
	JSONObject row = InvCache_FindRow(client, "inventoryId", inventoryId);
	if (row == null)
	{
		return false;
	}
	row.GetString("inventoryId", item.inventoryId, sizeof(item.inventoryId));
	row.GetString("itemRef", item.itemRef, sizeof(item.itemRef));
	row.GetString("name", item.name, sizeof(item.name));
	Items_Effect(row, item.unusual, sizeof(item.unusual));
	row.GetString("quality", item.quality, sizeof(item.quality));
	row.GetString("type", item.type, sizeof(item.type));
	row.GetString("function", item.itemFn, sizeof(item.itemFn));
	item.favourite = row.GetBool("favourite");
	item.keepsake = row.HasKey("keepsake") && row.GetBool("keepsake");
	item.count = row.GetInt("count");
	bool worn = row.GetBool("equipped");
	delete row;
	// The detail's equippedSlots/equipSlots, from the local loadout and slot table.
	// The slot may hold another copy of the item, plain or Unusual (#1724).
	item.equippedSlot[0] = '\0';
	if (worn)
	{
		Slots_FindByRef(client, item.itemRef, item.equippedSlot, sizeof(item.equippedSlot));
	}
	item.equippable = Slots_TypeFits(item.type);
	item.detailed = false;
	return true;
}

/** SelectedItem of a GET .../inventory/:id answer. */
static void Inspect_Fill(JSONObject obj, SelectedItem item)
{
	obj.GetString("inventoryId", item.inventoryId, sizeof(item.inventoryId));
	obj.GetString("itemRef", item.itemRef, sizeof(item.itemRef));
	obj.GetString("name", item.name, sizeof(item.name));
	Items_Effect(obj, item.unusual, sizeof(item.unusual));
	obj.GetString("quality", item.quality, sizeof(item.quality));
	obj.GetString("type", item.type, sizeof(item.type));
	obj.GetString("function", item.itemFn, sizeof(item.itemFn));
	obj.GetString("description", item.description, sizeof(item.description));
	item.favourite = obj.GetBool("favourite");
	item.keepsake = obj.HasKey("keepsake") && obj.GetBool("keepsake");
	item.sellable = obj.GetBool("sellable");
	item.sellPriceCents = obj.GetInt("sellPriceCents");
	item.priceCents = obj.GetInt("priceCents");
	item.count = obj.GetInt("count");
	// Optional keys: the copy's server-rolled level and the shared type text.
	item.level = obj.HasKey("level") ? obj.GetInt("level") : 0;
	Style_FromJson(obj, item.styles, sizeof(item.styles));
	item.explanation[0] = '\0';
	if (obj.HasKey("typeExplanation"))
	{
		obj.GetString("typeExplanation", item.explanation, sizeof(item.explanation));
	}
	item.equippedSlot[0] = '\0';
	JSONArray equipped = view_as<JSONArray>(obj.Get("equippedSlots"));
	if (equipped != null && equipped.Length > 0)
	{
		equipped.GetString(0, item.equippedSlot, sizeof(item.equippedSlot));
	}
	delete equipped;
	JSONArray fits = view_as<JSONArray>(obj.Get("equipSlots"));
	item.equippable = fits != null && fits.Length > 0;
	delete fits;
	item.detailed = true;
}

/** The shop does not buy this item at all (a favourite only has to be unfavourited): no Sell key. */
bool Inspect_NoSale(SelectedItem item)
{
	return item.detailed && item.sellPriceCents <= 0;
}

/** What the panel shows of an item (a redraw only when it changed). */
static int Inspect_Sig(SelectedItem item)
{
	int sig = 17 + item.level * 31 + item.count * 7 + (item.favourite ? 1 : 0) + (item.equippable ? 2 : 0) + (item.keepsake ? 4 : 0)
		+ (Inspect_NoSale(item) ? 8 : 0);
	sig = Items_Hash(sig, item.name);
	sig = Items_Hash(sig, item.quality);
	sig = Items_Hash(sig, item.type);
	sig = Items_Hash(sig, item.description);
	sig = Items_Hash(sig, item.explanation);
	sig = Items_Hash(sig, item.styles);
	return Items_Hash(sig, item.equippedSlot);
}

/** Legacy Inv_CreateItem(..., bSearchItemId = true): inspect the equipped copy of an item, else the first. */
void Inspect_OpenByRef(int client, const char[] itemRef)
{
	// A cached backpack row of the item: no read to find its copy.
	JSONObject row = InvCache_FindRow(client, "itemRef", itemRef);
	if (row != null)
	{
		char id[ITEM_ID_LEN];
		row.GetString("inventoryId", id, sizeof(id));
		delete row;
		Inspect_Open(client, id);
		return;
	}
	char path[96];
	if (!Items_PlayerPath(client, "/inventory", path, sizeof(path)))
	{
		Items_Unavailable(client);
		return;
	}
	strcopy(s_InspectAsked[client], sizeof(s_InspectAsked[]), itemRef);
	Items_Loading(client);
	Titan_LoadingRetry(client, Inspect_Retry, true);
	StringMap query = new StringMap();
	query.SetString("itemId", itemRef);
	query.SetString("limit", "50"); // a row per Unusual effect (#1724)
	TitanAPI_Get(path, query, Inspect_OnFirstCopy, Items_RequestData(client));
	delete query;
}

/** Retry on the loading panel: the item asked for last, by inventory row or (byRef) by item. */
static void Inspect_Retry(int client, any byRef)
{
	char asked[ITEM_ID_LEN];
	strcopy(asked, sizeof(asked), s_InspectAsked[client]);
	if (byRef)
	{
		Inspect_OpenByRef(client, asked);
	}
	else
	{
		Inspect_Open(client, asked);
	}
}

public void Inspect_OnFirstCopy(int status, JSON body, const char[] error, any data)
{
	int client = Items_RequestClient(data);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	if (status != 200 || body == null)
	{
		Titan_LoadingFailed(client, "The item did not load.");
		return;
	}
	JSONArray rows = view_as<JSONArray>(view_as<JSONObject>(body).Get("items"));
	if (rows == null || rows.Length == 0)
	{
		delete rows;
		// The equipped item is no longer owned: offer the slot's item list instead.
		Backpack_Open(client, View_Type, g_Menu[client].filter);
		return;
	}
	char id[ITEM_ID_LEN];
	bool worn = false;
	for (int i = 0; i < rows.Length && !worn; i++)
	{
		JSONObject row = view_as<JSONObject>(rows.Get(i));
		worn = row.GetBool("equipped");
		if (worn || i == 0)
		{
			row.GetString("inventoryId", id, sizeof(id));
		}
		delete row;
	}
	delete rows;
	Inspect_Open(client, id);
}

public void Inspect_OnDetail(int status, JSON body, const char[] error, any data)
{
	DataPack pack = view_as<DataPack>(data);
	pack.Reset();
	int mode = pack.ReadCell();
	int token = pack.ReadCell();
	int epoch = pack.ReadCell();
	float startedAt = pack.ReadFloat();
	char inventoryId[ITEM_ID_LEN];
	pack.ReadString(inventoryId, sizeof(inventoryId));
	delete pack;
	if (mode == INSPECT_BEHIND || mode == INSPECT_BEHIND_LAST)
	{
		Inspect_OnBehind(GetClientOfUserId(token), mode, status, body, epoch, startedAt, inventoryId);
		return;
	}

	int client = Items_RequestClient(token);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	TitanPerf_Log("inspect", "api", startedAt);
	if (status == 404)
	{
		InvCache_ForgetDetail(client, inventoryId);
		PrintToChat(client, "%s The item does not exist or is no longer in your inventory.", CHAT_TAG);
		Backpack_ProcessPrevious(client);
		return;
	}
	if (status != 200 || body == null)
	{
		Titan_LoadingFailed(client, "The item did not load.");
		return;
	}
	InvCache_PutDetail(client, inventoryId, epoch, body);
	SelectedItem item;
	Inspect_Fill(view_as<JSONObject>(body), item);
	g_Selected[client] = item;
	if (mode == INSPECT_SELL)
	{
		Sell_Panel(client);
		return;
	}
	Preview_Show(client);
	Inspect_Panel(client);
}

/** The detail read behind a cached panel arrived. */
static void Inspect_OnBehind(int client, int mode, int status, JSON body, int epoch, float startedAt, const char[] inventoryId)
{
	if (client == 0)
	{
		return;
	}
	TitanPerf_Log("inspect", "bg", startedAt);
	bool selected = StrEqual(g_Selected[client].inventoryId, inventoryId);
	bool shown = selected && g_Menu[client].inspectOpen;
	if (status == 404)
	{
		InvCache_ForgetDetail(client, inventoryId);
		if (shown)
		{
			g_Menu[client].inspectOpen = false;
			PrintToChat(client, "%s The item does not exist or is no longer in your inventory.", CHAT_TAG);
			Backpack_ProcessPrevious(client);
		}
		return;
	}
	if (status != 200 || body == null)
	{
		return; // the cached panel stays
	}
	InvCache_PutDetail(client, inventoryId, epoch, body); // an outdated read only fills a gap
	if (epoch != InvCache_Epoch(client))
	{
		// An item moved (or was changed here) during the read: it may be older than the panel.
		if (mode == INSPECT_BEHIND && shown)
		{
			Inspect_Fetch(client, inventoryId, INSPECT_BEHIND_LAST, GetClientUserId(client), GetEngineTime());
		}
		return;
	}
	if (!selected)
	{
		return;
	}
	SelectedItem item;
	Inspect_Fill(view_as<JSONObject>(body), item);
	bool changed = Inspect_Sig(item) != Inspect_Sig(g_Selected[client]);
	bool previewDue = !g_Selected[client].detailed;
	g_Selected[client] = item; // sell price, level, description
	if (shown && previewDue)
	{
		Preview_Show(client);
	}
	if (shown && changed)
	{
		Inspect_Panel(client);
	}
}

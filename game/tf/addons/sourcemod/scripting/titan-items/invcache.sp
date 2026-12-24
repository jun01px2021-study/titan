// titan-items: backpack pages and inspect details kept per player in memory, so
// !inv, !si, !chests, the type/rarity lists and the inspect panel open without
// the ~0.4-1 s round trip to the API (#41). Page 1 of the whole backpack is
// prefetched when the player loads, spread over a few seconds so a map change
// is no burst. When that page holds the whole backpack (one page), every
// filtered view (type, rarity, search, chests, Unusual) is cut from it with the API's
// rules (invcache_filter.sp): no read at all. Lookups, optimistic edits and
// inspect details live in invcache_details.sp.
//
// Stale-while-revalidate: nothing is dropped because an item may have moved.
// Item moves (the inventory/loadout sections, item events, chest opens,
// purchases, drops: InvCache_MovesItems) bump the player's epoch, which marks
// every page stale: the next open shows the cached page at once and refreshes
// it behind, and the list is redrawn only when it is still on screen and its
// rows changed. A read that started before a bump never overwrites a page
// (it may predate an optimistic patch); it only fills a missing one. Pages
// survive a map change (owned by the userid) and are freed when the player
// leaves.

/** A page younger than this and not invalidated is served without a refresh behind. */
#define INVCACHE_SECONDS 120
#define INVCACHE_MAX_PAGES 8
/** A player who opened the backpack this recently gets page 1 refetched after an item moved. */
#define INVCACHE_ACTIVE_SECONDS 300
#define INVCACHE_REFETCH_DELAY 2.0
/** A list on screen is refreshed sooner (several moves of one action are still coalesced). */
#define INVCACHE_REDRAW_DELAY 0.5
/** Prefetch window after a load: players of one map change do not all read at once. */
#define INVCACHE_PREFETCH_MIN 1.0
#define INVCACHE_PREFETCH_MAX 10.0

static StringMap s_Pages[MAXPLAYERS + 1];     // key -> JSON page (owned)
static StringMap s_Meta[MAXPLAYERS + 1];      // key -> { epoch, fetched at }
static StringMap s_Inflight[MAXPLAYERS + 1];  // key -> epoch of the read in flight
static int s_Owner[MAXPLAYERS + 1];           // userid the cache belongs to
static int s_Epoch[MAXPLAYERS + 1];
static int s_LastOpen[MAXPLAYERS + 1];
static Handle s_Refetch[MAXPLAYERS + 1];

static void InvCache_Key(BackpackView view, const char[] filter, int page, char[] key, int maxlen)
{
	Format(key, maxlen, "%d|%d|%s", view, page, filter);
}

/** titan-perf command name of a backpack view. */
void InvCache_PerfName(BackpackView view, char[] name, int maxlen)
{
	strcopy(name, maxlen, view == View_Search ? "si" : (view == View_Chests ? "chest" : "inv"));
}

/** Delete every JSON value of the map, then the map. */
void InvCache_FreeMap(StringMap &map)
{
	if (map == null)
	{
		return;
	}
	StringMapSnapshot snap = map.Snapshot();
	char key[96];
	for (int i = 0; i < snap.Length; i++)
	{
		snap.GetKey(i, key, sizeof(key));
		JSON value;
		if (map.GetValue(key, value))
		{
			delete value;
		}
	}
	delete snap;
	delete map;
}

/** Forget everything cached in the slot (a new player, a leave, a reload). */
void InvCache_Drop(int client)
{
	s_Epoch[client]++;
	InvCache_FreeMap(s_Pages[client]);
	InvCache_DropDetails(client);
	delete s_Meta[client];
	delete s_Inflight[client];
	delete s_Refetch[client];
	s_Owner[client] = 0;
	s_LastOpen[client] = 0;
}

/** The cache of the slot belongs to the player in it now (a reused slot starts empty). */
void InvCache_Claim(int client)
{
	int userId = GetClientUserId(client);
	if (s_Owner[client] != userId)
	{
		InvCache_Drop(client);
		s_Owner[client] = userId;
	}
}

/** Disconnect (also every map change): the pages stay for the same userid; timers go. */
void InvCache_OnDisconnect(int client)
{
	delete s_Refetch[client];
}

int InvCache_Epoch(int client)
{
	return s_Epoch[client];
}

/** The cache of the slot belongs to the player in it now (nothing to read or edit otherwise). */
bool InvCache_Owns(int client)
{
	return s_Owner[client] == GetClientUserId(client);
}

/** The stored pages of the player (key -> JSON page, owned by the cache), or null. */
StringMap InvCache_Pages(int client)
{
	return InvCache_Owns(client) ? s_Pages[client] : null;
}

/** Bump the epoch: every page is stale and reads in flight no longer overwrite. */
void InvCache_Bump(int client)
{
	s_Epoch[client]++;
}

static void InvCache_Schedule(int client, float delay)
{
	if (s_Refetch[client] == null)
	{
		s_Refetch[client] = CreateTimer(delay, Timer_InvCacheRefetch, GetClientUserId(client));
	}
}

/** Load: prefetch page 1 at a random moment of the next seconds (kept pages turn stale). */
void InvCache_OnPlayerLoaded(int client, bool fromCache)
{
	if (!Items_IsHuman(client))
	{
		return;
	}
	InvCache_Claim(client);
	if (fromCache || !TitanAPI_IsOnline())
	{
		return; // the live load follows
	}
	InvCache_Bump(client); // pages kept over a map change may be older than this snapshot
	InvCache_Schedule(client, GetRandomFloat(INVCACHE_PREFETCH_MIN, INVCACHE_PREFETCH_MAX));
}

/** An item of the player may have moved: everything turns stale, what is looked at is refreshed. */
void InvCache_Invalidate(int client)
{
	if (!Items_IsHuman(client) || s_Owner[client] != GetClientUserId(client))
	{
		return; // nothing cached for this player
	}
	InvCache_Bump(client);
	if (g_Menu[client].listOpen)
	{
		InvCache_Schedule(client, INVCACHE_REDRAW_DELAY);
	}
	else if (s_LastOpen[client] > 0 && GetTime() - s_LastOpen[client] < INVCACHE_ACTIVE_SECONDS)
	{
		InvCache_Schedule(client, INVCACHE_REFETCH_DELAY);
	}
}

public Action Timer_InvCacheRefetch(Handle timer, any userId)
{
	int client = GetClientOfUserId(userId);
	if (client == 0)
	{
		return Plugin_Stop;
	}
	s_Refetch[client] = null;
	if (g_Menu[client].listOpen)
	{
		char filter[64];
		strcopy(filter, sizeof(filter), g_Menu[client].filter);
		InvCache_Revalidate(client, g_Menu[client].view, filter, g_Menu[client].page);
	}
	else
	{
		InvCache_Revalidate(client, View_All, "", 1);
	}
	return Plugin_Stop;
}

/** The stored page of a key (owned by the cache) and whether it is fresh. */
static JSON InvCache_Stored(int client, const char[] key, bool &fresh)
{
	fresh = false;
	JSON body = null;
	if (s_Pages[client] == null || !s_Pages[client].GetValue(key, body))
	{
		return null;
	}
	int meta[2];
	if (s_Meta[client] != null && s_Meta[client].GetArray(key, meta, sizeof(meta)))
	{
		fresh = meta[0] == s_Epoch[client] && GetTime() - meta[1] < INVCACHE_SECONDS;
	}
	return body;
}

/** Page 1 of the whole backpack when it holds every item (filtered views are cut from it). */
static JSONObject InvCache_WholeBackpack(int client, bool &fresh)
{
	char key[96];
	InvCache_Key(View_All, "", 1, key, sizeof(key));
	JSONObject whole = view_as<JSONObject>(InvCache_Stored(client, key, fresh));
	if (whole == null || !whole.HasKey("pages") || whole.GetInt("pages") > 1)
	{
		return null;
	}
	return whole;
}

/**
 * The page to show at once, as a new handle the CALLER deletes, or null (then
 * read it with InvCache_Fetch). `open`: the player opens it now; a stale page
 * is then refreshed behind (Backpack_OnPageRefreshed redraws it).
 */
JSON InvCache_Get(int client, BackpackView view, const char[] filter, int page, bool open = true)
{
	InvCache_Claim(client);
	if (open)
	{
		s_LastOpen[client] = GetTime();
	}
	bool fresh;
	if (view != View_All && page == 1)
	{
		JSONObject whole = InvCache_WholeBackpack(client, fresh);
		if (whole != null)
		{
			if (open && !fresh)
			{
				InvCache_Revalidate(client, View_All, "", 1);
			}
			return InvCache_Cut(whole, view, filter);
		}
	}
	char key[96];
	InvCache_Key(view, filter, page, key, sizeof(key));
	JSON body = InvCache_Stored(client, key, fresh);
	if (body == null)
	{
		return null;
	}
	if (open && !fresh)
	{
		InvCache_Revalidate(client, view, filter, page);
	}
	return view_as<JSON>(CloneHandle(body));
}

/** Refresh behind (nobody waits): skipped when fresh or already in flight. */
void InvCache_Revalidate(int client, BackpackView view, const char[] filter, int page)
{
	InvCache_Claim(client);
	char own[64];
	strcopy(own, sizeof(own), filter);
	bool fresh;
	if (view != View_All && page == 1 && InvCache_WholeBackpack(client, fresh) != null)
	{
		view = View_All; // filtered views are cut from the whole backpack
		own[0] = '\0';
	}
	char key[96];
	InvCache_Key(view, own, page, key, sizeof(key));
	int flying;
	if (s_Inflight[client] != null && s_Inflight[client].GetValue(key, flying) && flying == s_Epoch[client])
	{
		return;
	}
	if (InvCache_Stored(client, key, fresh) != null && fresh)
	{
		return;
	}
	InvCache_Fetch(client, view, own, page, 0, GetEngineTime());
}

/** GET one backpack page and store it. requestData != 0: a player waits, render it then. */
void InvCache_Fetch(int client, BackpackView view, const char[] filter, int page, int requestData, float startedAt)
{
	char path[96];
	if (!Items_PlayerPath(client, "/inventory", path, sizeof(path)))
	{
		return;
	}
	InvCache_Claim(client);
	StringMap query = new StringMap();
	char pageText[8];
	IntToString(page, pageText, sizeof(pageText));
	query.SetString("page", pageText);
	query.SetString("limit", INVENTORY_PAGE_SIZE);
	switch (view)
	{
		case View_Type:
		{
			char type[64], find[64];
			InvCache_SplitFilter(filter, type, sizeof(type), find, sizeof(find));
			query.SetString("type", type);
			if (find[0] != '\0')
			{
				query.SetString("q", find);
			}
			query.SetString("order", "unusual"); // a list to pick from: Unusual copies first (#1724)
		}
		case View_Rarity:
		{
			query.SetString("rarity", filter);
		}
		case View_Search:
		{
			query.SetString("q", filter);
		}
		case View_Chests:
		{
			query.SetString("kind", "chest");
			if (filter[0] != '\0')
			{
				query.SetString("q", filter);
			}
		}
		case View_Unusual:
		{
			query.SetString("kind", "unusual");
		}
	}
	char key[96];
	InvCache_Key(view, filter, page, key, sizeof(key));
	if (s_Inflight[client] == null)
	{
		s_Inflight[client] = new StringMap();
	}
	s_Inflight[client].SetValue(key, s_Epoch[client]);
	DataPack pack = new DataPack();
	pack.WriteCell(GetClientUserId(client));
	pack.WriteCell(s_Epoch[client]);
	pack.WriteCell(requestData);
	pack.WriteCell(view);
	pack.WriteCell(page);
	pack.WriteFloat(startedAt);
	pack.WriteString(filter);
	TitanAPI_Get(path, query, InvCache_OnPage, pack);
	delete query;
}

/** Store a read; false when it was not stored (older than a stored page). */
static bool InvCache_Store(int client, const char[] key, int epoch, JSON body)
{
	if (s_Pages[client] == null)
	{
		s_Pages[client] = new StringMap();
		s_Meta[client] = new StringMap();
	}
	JSON old = null;
	bool had = s_Pages[client].GetValue(key, old);
	if (had && epoch != s_Epoch[client])
	{
		return false; // may predate a move or an optimistic patch: the stored page stays
	}
	if (!had && s_Pages[client].Size >= INVCACHE_MAX_PAGES)
	{
		// Full: keep page 1 of the whole backpack (every view is cut from it), drop the rest.
		char whole[96];
		InvCache_Key(View_All, "", 1, whole, sizeof(whole));
		StringMapSnapshot snap = s_Pages[client].Snapshot();
		char other[96];
		for (int i = 0; i < snap.Length; i++)
		{
			snap.GetKey(i, other, sizeof(other));
			if (!StrEqual(other, whole))
			{
				JSON page;
				s_Pages[client].GetValue(other, page);
				delete page;
				s_Pages[client].Remove(other);
				s_Meta[client].Remove(other);
			}
		}
		delete snap;
	}
	delete old;
	s_Pages[client].SetValue(key, CloneHandle(body));
	int meta[2];
	meta[0] = epoch;
	meta[1] = GetTime();
	s_Meta[client].SetArray(key, meta, sizeof(meta));
	return true;
}

public void InvCache_OnPage(int status, JSON body, const char[] error, any data)
{
	DataPack pack = view_as<DataPack>(data);
	pack.Reset();
	int userId = pack.ReadCell();
	int epoch = pack.ReadCell();
	int requestData = pack.ReadCell();
	BackpackView view = pack.ReadCell();
	int page = pack.ReadCell();
	float startedAt = pack.ReadFloat();
	char filter[64];
	pack.ReadString(filter, sizeof(filter));
	delete pack;

	char name[16];
	InvCache_PerfName(view, name, sizeof(name));
	int client = GetClientOfUserId(userId);
	bool stored = false;
	if (client != 0 && s_Owner[client] == userId)
	{
		char key[96];
		InvCache_Key(view, filter, page, key, sizeof(key));
		int flying;
		if (s_Inflight[client] != null && s_Inflight[client].GetValue(key, flying) && flying == epoch)
		{
			s_Inflight[client].Remove(key);
		}
		if (status == 200 && body != null)
		{
			stored = InvCache_Store(client, key, epoch, body);
		}
	}
	if (requestData != 0)
	{
		Backpack_OnList(status, body, error, requestData);
		TitanPerf_Log(name, "api", startedAt);
		return;
	}
	TitanPerf_Log(name, "bg", startedAt);
	if (stored)
	{
		Backpack_OnPageRefreshed(client);
	}
}

/* ------------------------------- invalidation -------------------------------- */

/**
 * Event types that can move, grant or consume items (or change the equipped
 * flag): this plugin's item events, chest opens and other uses, purchases,
 * drops, rewards. Everything else (counters, chat, sessions, settings, ...)
 * leaves the backpack alone.
 */
static bool InvCache_MovesItems(const char[] type)
{
	if (StrContains(type, "items.") == 0)
	{
		return !StrEqual(type, TITAN_EV_ITEMS_TRADE_LINK);
	}
	if (StrContains(type, "store.") == 0)
	{
		// store.use (chests), store.purchase, store.consume*, and of the cart only its payment
		return StrContains(type, "store.cart.") != 0 || StrEqual(type, "store.cart.checkout");
	}
	return StrContains(type, "casino.") == 0 || StrEqual(type, "economy.loot")
		|| StrEqual(type, "contracts.turnIn") || StrEqual(type, "farm.harvest");
}

/** An applied event that moves items marks the player's backpack stale. */
void InvCache_OnEventResult(const char[] type, const char[] steamId64, TitanEventStatus status)
{
	if ((status != TitanEvent_Applied && status != TitanEvent_Duplicate) || steamId64[0] == '\0'
		|| !InvCache_MovesItems(type))
	{
		return;
	}
	int client = TitanAPI_FindClientBySteamId64(steamId64);
	if (client > 0 && client <= MaxClients)
	{
		InvCache_Invalidate(client);
	}
}

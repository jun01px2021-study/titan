// titan-farm: the farm menu. Status (the crops and their stages, drips, next
// drip) from the kept farm state, then water 1 / 10 / all (one crop after the
// other), harvest every ripe crop, or plant seeds from the bag in the empty
// beds: the seed list stays open while there is a bed and a seed (#2029).
// `!farm` opens from memory (#41: GET /players/<id>/farm is ~300 ms from HK)
// and reads the farm behind when the copy is older than FARM_FRESH_SECONDS;
// only a player whose farm was never read waits on it.
// Every action result carries the new farm, which redraws the menu.

#define FARM_CROP_LINES 5

/** Open the farm: from memory when kept (read behind when stale or `refresh`), else wait on the read. */
void Menu_Load(int client, bool refresh = false)
{
	float startedAt = GetEngineTime();
	if (Farm_HasView(client))
	{
		Titan_ResetLoading(client);
		Menu_Show(client);
		TitanPerf_Log("farm", "cache", startedAt);
		if (refresh || g_View[client].stale || startedAt - g_View[client].at >= FARM_FRESH_SECONDS)
		{
			Menu_Fetch(client, false);
		}
		return;
	}
	Menu_Fetch(client, true);
}

/** Read the farm. `wait`: the player has nothing to see yet (loading panel, menu on the answer). */
void Menu_Fetch(int client, bool wait)
{
	char steamId[32], path[64];
	if (!g_bApi || !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		if (wait)
		{
			Farm_Unavailable(client);
		}
		return;
	}
	if (wait)
	{
		Titan_ShowLoading(client, "Loading your farm");
		Titan_LoadingRetry(client, Menu_Retry);
		g_Waiting[client] = true;
	}
	float now = GetEngineTime();
	if (g_Fetching[client] && now - g_FetchAt[client] < FARM_FETCH_LIMIT)
	{
		return; // one read per player; its answer serves this open too
	}
	g_Fetching[client] = true;
	g_FetchAt[client] = now;
	g_FetchEpoch[client] = g_Epoch[client];
	Format(path, sizeof(path), "/players/%s/farm", steamId);
	StringMap query = new StringMap();
	TitanAPI_Get(path, query, Menu_OnLoaded, GetClientUserId(client));
	delete query;
}

static void Menu_Retry(int client, any data)
{
	Menu_Load(client);
}

public void Menu_OnLoaded(int httpStatus, JSON body, const char[] error, any userId)
{
	int client = GetClientOfUserId(userId);
	if (client == 0 || !g_Fetching[client])
	{
		return;
	}
	g_Fetching[client] = false;
	bool waiting = g_Waiting[client];
	g_Waiting[client] = false;
	TitanPerf_Log("farm", waiting ? "api" : "bg", g_FetchAt[client]);
	if (!Farm_IsHuman(client))
	{
		return;
	}
	bool ok = httpStatus == 200 && body != null;
	bool changed = false;
	// An action result newer than this read (or still on its way) owns the farm.
	if (ok && g_FetchEpoch[client] == g_Epoch[client] && !g_Pending[client])
	{
		changed = Farm_StoreState(client, view_as<JSONObject>(body));
	}
	if (waiting)
	{
		if (!Titan_HideLoading(client))
		{
			return;
		}
		if (!Farm_HasView(client))
		{
			Titan_LoadingFailed(client, "Your farm did not load.");
			return;
		}
		Menu_Show(client);
	}
	else if (changed && g_FarmMenu[client] != null)
	{
		Menu_Show(client); // only over our own status menu, never over another one
	}
}

/**
 * One line per crop, "2 Med Cabbage: Tree 45%". SourceMod caps a whole menu
 * at 512 bytes, so a bigger farm ends with "and 3 more".
 */
static void Menu_CropLines(int client, char[] out, int maxlen)
{
	int count = g_View[client].crops;
	if (count == 0)
	{
		strcopy(out, maxlen, "Nothing planted. Plant a seed!");
		return;
	}
	int shown = count > FARM_CROP_LINES ? FARM_CROP_LINES - 1 : count;
	int len = 0;
	for (int i = 0; i < shown; i++)
	{
		len += FormatEx(out[len], maxlen - len, "%s%d %s: ", i > 0 ? "\n" : "", g_Crops[client][i].bed, g_Crops[client][i].name);
		if (g_Crops[client][i].ripe)
		{
			len += strcopy(out[len], maxlen - len, "Ready");
		}
		else
		{
			len += FormatEx(out[len], maxlen - len, "%s %d%%", g_Crops[client][i].stage, g_Crops[client][i].progressPct);
		}
	}
	if (shown < count)
	{
		FormatEx(out[len], maxlen - len, "\nand %d more", count - shown);
	}
}

/** "Drips: 42/100, next in 12s" (or "full"), aged from the kept state to now. */
static void Menu_DripLine(int client, int drips, int next, int full, char[] out, int maxlen)
{
	int cap = g_View[client].dripCap;
	if (next <= 0)
	{
		Format(out, maxlen, "Drips: %d/%d (full)", drips, cap);
		return;
	}
	char wait[32], fullText[32];
	Titan_DurationToString(next, wait, sizeof(wait));
	Titan_DurationToString(full, fullText, sizeof(fullText));
	Format(out, maxlen, "Drips: %d/%d, next in %s (full in %s)", drips, cap, wait, fullText);
}

static int Menu_RipeCount(int client)
{
	int ripe = 0;
	for (int i = 0; i < g_View[client].crops; i++)
	{
		ripe += g_Crops[client][i].ripe ? 1 : 0;
	}
	return ripe;
}

static bool Menu_HasSeed(int client)
{
	for (int i = 0; i < FARM_CROPS; i++)
	{
		if (g_SeedCount[client][i] > 0)
		{
			return true;
		}
	}
	return false;
}

/** After a seed went in: the seed list again while a bed and a seed are left, else the farm. */
void Menu_ShowNextSeed(int client)
{
	if (g_View[client].crops < g_View[client].beds && Menu_HasSeed(client))
	{
		Menu_ShowSeeds(client);
		return;
	}
	Menu_Show(client);
}

/** Draw the status menu from the kept farm (Farm_HasView must be true). */
void Menu_Show(int client)
{
	int dripCount = 0, next = 0, full = 0;
	Farm_AgedDrips(client, dripCount, next, full);
	char crops[256], drips[96], week[64], paid[24], cap[24], status[80];
	Menu_CropLines(client, crops, sizeof(crops));
	Menu_DripLine(client, dripCount, next, full, drips, sizeof(drips));
	Titan_FormatCredits(g_View[client].weekPaidCents, paid, sizeof(paid));
	Titan_FormatCredits(g_View[client].weekCapCents, cap, sizeof(cap));
	Format(week, sizeof(week), "This week: %s of %s", paid, cap);
	status[0] = '\0';
	if (g_Pending[client])
	{
		Format(status, sizeof(status), "\n \n%s", g_PendingText[client]);
	}

	bool thirsty = false;
	for (int i = 0; i < g_View[client].crops; i++)
	{
		thirsty = thirsty || !g_Crops[client][i].ripe;
	}
	bool canWater = thirsty && dripCount > 0;
	bool freeBed = g_View[client].crops < g_View[client].beds;
	bool hasSeed = Menu_HasSeed(client);
	int ripe = Menu_RipeCount(client);
	char harvest[32];
	strcopy(harvest, sizeof(harvest), "Harvest");
	if (ripe > 1)
	{
		FormatEx(harvest, sizeof(harvest), "Harvest all (%d)", ripe);
	}
	if (freeBed && !hasSeed && !g_Pending[client])
	{
		strcopy(status, sizeof(status), "\n \nNo seeds. Play to find some,\nor buy: titan.tf/arcade/farm");
	}
	int draw = g_Pending[client] ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT;

	Menu menu = new Menu(Menu_Handler);
	Titan_MenuTitle(menu, "Titan Farm: %d of %d beds\n \n%s\n \n%s\n%s%s", g_View[client].crops, g_View[client].beds, crops, drips, week, status);
	menu.AddItem("w1", "Water 1 drip", canWater ? draw : ITEMDRAW_DISABLED);
	menu.AddItem("w10", "Water 10 drips", canWater ? draw : ITEMDRAW_DISABLED);
	menu.AddItem("wall", "Water all", canWater ? draw : ITEMDRAW_DISABLED);
	menu.AddItem("harvest", harvest, g_View[client].canHarvest ? draw : ITEMDRAW_DISABLED);
	menu.AddItem("plant", "Plant a seed", freeBed && hasSeed ? draw : ITEMDRAW_DISABLED);
	menu.AddItem("refresh", "Refresh");
	if (menu.Display(client, MENU_TIME_FOREVER))
	{
		g_FarmMenu[client] = menu;
	}
}

public int Menu_Handler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		// param1 is not the client here: forget the menu wherever it is kept.
		for (int i = 1; i <= MaxClients; i++)
		{
			if (g_FarmMenu[i] == menu)
			{
				g_FarmMenu[i] = null;
			}
		}
		delete menu;
		return 0;
	}
	if (action != MenuAction_Select)
	{
		return 0;
	}
	char info[16];
	menu.GetItem(param, info, sizeof(info));
	if (StrEqual(info, "w1"))
	{
		Actions_Water(client, "one");
	}
	else if (StrEqual(info, "w10"))
	{
		Actions_Water(client, "ten");
	}
	else if (StrEqual(info, "wall"))
	{
		Actions_Water(client, "all");
	}
	else if (StrEqual(info, "harvest"))
	{
		Actions_Harvest(client);
	}
	else if (StrEqual(info, "plant"))
	{
		Menu_ShowSeeds(client);
	}
	else
	{
		Menu_Load(client, true);
	}
	return 0;
}

static void Menu_ShowSeeds(int client)
{
	Menu menu = new Menu(Menu_SeedHandler);
	Titan_MenuTitle(menu, "Plant a seed\nEmpty beds: %d\n ", g_View[client].beds - g_View[client].crops);
	char label[80];
	for (int i = 0; i < FARM_CROPS; i++)
	{
		if (g_SeedCount[client][i] > 0)
		{
			Format(label, sizeof(label), "%s (x%d)", g_SeedName[client][i], g_SeedCount[client][i]);
			menu.AddItem(g_SeedId[client][i], label);
		}
	}
	if (menu.ItemCount == 0)
	{
		menu.AddItem("", "No seeds yet. Play to find some,", ITEMDRAW_DISABLED);
		menu.AddItem("", "or buy: titan.tf/arcade/farm", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_SeedHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Menu_Load(client);
	}
	else if (action == MenuAction_Select)
	{
		char cropId[FARM_ID_LEN];
		menu.GetItem(param, cropId, sizeof(cropId));
		if (cropId[0] != '\0')
		{
			Actions_Plant(client, cropId);
		}
	}
	return 0;
}

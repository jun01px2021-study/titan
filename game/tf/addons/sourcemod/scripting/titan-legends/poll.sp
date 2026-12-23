// titan-legends: `GET /legends` every minute (and on map start), on every
// server: the robot servers spawn from it, every server reports play on the
// front legend while it is not empty. The list is the legends awake now, empty
// while the event is off; a legend whose pool is empty or that left the list
// is despawned here and no longer spawned. The answer's `news` (a phase
// reached, an order filled or missed, the vote's result, a final blow, #775)
// is printed in chat once per line; lines already there when the plugin loads
// are not. Each legend's `escort` (#1002) goes to escort.sp, the scheduled
// `raids` (#383) to raids.sp.

void Poll_Start()
{
	delete g_hPollTimer;
	g_hPollTimer = CreateTimer(LEGENDS_POLL_SECONDS, Timer_Poll, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_Poll(Handle timer)
{
	Poll_Now();
	return Plugin_Continue;
}

void Poll_Now()
{
	if (!g_bApi)
	{
		return;
	}
	TitanAPI_Get("/legends", null, Poll_OnLegends);
}

public void Poll_OnLegends(int httpStatus, JSON body, const char[] error, any data)
{
	if (httpStatus == 404)
	{
		// No route (event off on this API): nothing to fight.
		g_iLegendCount = 0;
		g_iRematchCount = 0;
		g_fPolledAt = GetEngineTime();
		Poll_CheckBoss();
		Raids_Clear();
		return;
	}
	if (httpStatus != 200 || body == null)
	{
		// Keep the last list; spawning stops once it is stale (LEGENDS_STALE_SECONDS).
		return;
	}
	JSONObject root = view_as<JSONObject>(body);
	if (!root.HasKey("legends") || root.IsNull("legends"))
	{
		return;
	}
	JSONArray list = view_as<JSONArray>(root.Get("legends"));
	if (list == null)
	{
		return;
	}
	int count = 0;
	for (int i = 0; i < list.Length && count < LEGENDS_MAX; i++)
	{
		JSONObject row = view_as<JSONObject>(list.Get(i));
		if (row == null)
		{
			continue;
		}
		if (Poll_ReadLegend(row, g_Legends[count]))
		{
			Escort_Read(count, row); // its healer escort, for escort.sp (#1002)
			count++;
		}
		delete row;
	}
	delete list;
	g_iLegendCount = count;
	Poll_ReadRematches(root);
	g_fPolledAt = GetEngineTime();
	Poll_CheckBoss();
	Poll_ReadNews(root);
	Heal_Read(root);
	Target_Read(root);
	Raids_Read(root);
}

/** The beaten Legends that can come back (#1715); none when the API sends no list. */
static void Poll_ReadRematches(JSONObject root)
{
	g_iRematchCount = 0;
	if (!root.HasKey("rematches") || root.IsNull("rematches"))
	{
		return;
	}
	JSONArray list = view_as<JSONArray>(root.Get("rematches"));
	if (list == null)
	{
		return;
	}
	for (int i = 0; i < list.Length && g_iRematchCount < LEGENDS_MAX; i++)
	{
		JSONObject row = view_as<JSONObject>(list.Get(i));
		if (row == null)
		{
			continue;
		}
		if (Poll_ReadLegend(row, g_Rematches[g_iRematchCount]))
		{
			g_iRematchCount++;
		}
		delete row;
	}
	delete list;
}

static bool Poll_NewsSeen(const char[] id)
{
	for (int i = 0; i < LEGENDS_NEWS_SEEN; i++)
	{
		if (StrEqual(g_sNewsSeen[i], id))
		{
			return true;
		}
	}
	return false;
}

/** Print the news lines not printed yet (the first answer only marks them). */
static void Poll_ReadNews(JSONObject root)
{
	if (!root.HasKey("news") || root.IsNull("news"))
	{
		return;
	}
	JSONArray list = view_as<JSONArray>(root.Get("news"));
	if (list == null)
	{
		return;
	}
	char id[32], text[256];
	for (int i = 0; i < list.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(list.Get(i));
		if (row == null)
		{
			continue;
		}
		Poll_String(row, "id", id, sizeof(id));
		Poll_String(row, "text", text, sizeof(text));
		delete row;
		if (id[0] == '\0' || text[0] == '\0' || Poll_NewsSeen(id))
		{
			continue;
		}
		strcopy(g_sNewsSeen[g_iNewsSeenNext], sizeof(g_sNewsSeen[]), id);
		g_iNewsSeenNext = (g_iNewsSeenNext + 1) % LEGENDS_NEWS_SEEN;
		if (g_bNewsPrimed)
		{
			TitanAPI_SanitizeRemoteText(text, sizeof(text));
			PrintToChatAll("\x07FFD700[Legends]\x01 %s", text);
		}
	}
	delete list;
	g_bNewsPrimed = true;
}

static int Poll_Int(JSONObject row, const char[] key)
{
	if (!row.HasKey(key) || row.IsNull(key))
	{
		return 0;
	}
	return row.GetInt(key);
}

/** An optional whole number of a row, or `fallback` when missing or null. */
static int Poll_IntOr(JSONObject row, const char[] key, int fallback)
{
	if (!row.HasKey(key) || row.IsNull(key))
	{
		return fallback;
	}
	return row.GetInt(key);
}

/** The legend's cosmetics with their paint, style and unusual effect (#860). */
static void Poll_ReadCosmetics(JSONObject row, Legend legend)
{
	legend.cosmeticCount = 0;
	if (!row.HasKey("cosmetics") || row.IsNull("cosmetics"))
	{
		return;
	}
	JSONArray list = view_as<JSONArray>(row.Get("cosmetics"));
	if (list == null)
	{
		return;
	}
	for (int i = 0; i < list.Length && legend.cosmeticCount < LEGENDS_ITEMS_MAX; i++)
	{
		JSONObject item = view_as<JSONObject>(list.Get(i));
		if (item == null)
		{
			continue;
		}
		int defindex = Poll_Int(item, "defindex");
		if (defindex > 0)
		{
			int n = legend.cosmeticCount;
			legend.cosmetics[n] = defindex;
			legend.cosmeticPaint[n] = Poll_IntOr(item, "paint", -1);
			legend.cosmeticStyle[n] = Poll_IntOr(item, "style", -1);
			legend.cosmeticUnusual[n] = Poll_IntOr(item, "unusual", 0);
			legend.cosmeticCount = n + 1;
		}
		delete item;
	}
	delete list;
}

static void Poll_String(JSONObject row, const char[] key, char[] out, int maxlen)
{
	out[0] = '\0';
	if (row.HasKey(key) && !row.IsNull(key))
	{
		row.GetString(key, out, maxlen);
	}
}

/** Item defindexes of `weapons` / `cosmetics` (an item without one is skipped). */
static int Poll_ReadItems(JSONObject row, const char[] key, int[] items, int maxItems)
{
	if (!row.HasKey(key) || row.IsNull(key))
	{
		return 0;
	}
	JSONArray list = view_as<JSONArray>(row.Get(key));
	if (list == null)
	{
		return 0;
	}
	int count = 0;
	for (int i = 0; i < list.Length && count < maxItems; i++)
	{
		JSONObject item = view_as<JSONObject>(list.Get(i));
		if (item == null)
		{
			continue;
		}
		int defindex = Poll_Int(item, "defindex");
		if (defindex > 0)
		{
			items[count++] = defindex;
		}
		delete item;
	}
	delete list;
	return count;
}

/** One legend of the answer; false when it is not usable (bad id). */
static bool Poll_ReadLegend(JSONObject row, Legend legend)
{
	Poll_String(row, "id", legend.id, sizeof(legend.id));
	if (!Legends_IsObjectId(legend.id))
	{
		return false;
	}
	Poll_String(row, "name", legend.name, sizeof(legend.name));
	TitanAPI_SanitizeRemoteText(legend.name, sizeof(legend.name));
	Poll_String(row, "numeral", legend.numeral, sizeof(legend.numeral));
	TitanAPI_SanitizeRemoteText(legend.numeral, sizeof(legend.numeral));
	Poll_String(row, "power", legend.power, sizeof(legend.power));

	char key[16];
	Poll_String(row, "className", key, sizeof(key));
	legend.classType = Legends_ClassFromKey(key);
	Poll_String(row, "team", key, sizeof(key));
	legend.blu = StrEqual(key, "blu", false);

	legend.slot = Poll_Int(row, "slot");
	legend.robotHealth = Poll_Int(row, "robotHealth");
	legend.health = Poll_Int(row, "health");
	legend.maxHealth = Poll_Int(row, "maxHealth");
	Poll_String(row, "phase", legend.phase, sizeof(legend.phase));
	Poll_String(row, "phaseLabel", legend.phaseLabel, sizeof(legend.phaseLabel));
	TitanAPI_SanitizeRemoteText(legend.phaseLabel, sizeof(legend.phaseLabel));
	legend.weaponCount = Poll_ReadItems(row, "weapons", legend.weapons, LEGENDS_ITEMS_MAX);
	Poll_ReadCosmetics(row, legend);
	return true;
}

/** Index of a legend in the last poll, -1 when it is not awake. */
int Poll_Find(const char[] id)
{
	for (int i = 0; i < g_iLegendCount; i++)
	{
		if (StrEqual(g_Legends[i].id, id))
		{
			return i;
		}
	}
	return -1;
}

/** A legend that can fight here: a known class, a robot and pool health left. */
static bool Poll_CanFight(const Legend legend)
{
	return legend.classType != 0 && legend.health > 0 && legend.robotHealth > 0;
}

/** A legend is awake (last good poll, not stale): play on this server hits the front one. */
bool Poll_IsLive()
{
	return g_iLegendCount > 0 && g_fPolledAt > 0.0 && GetEngineTime() - g_fPolledAt <= LEGENDS_STALE_SECONDS;
}

/**
 * The legend to spawn now: a random awake one, not the one this server fought
 * last (#871). The list is the last poll (every minute and at map start), so a
 * new day's legends are picked up at the next wave or round with no restart.
 * False when none can fight or the list is stale.
 */
bool Poll_Pick(Legend out)
{
	if (g_iLegendCount == 0 || g_fPolledAt <= 0.0 || GetEngineTime() - g_fPolledAt > LEGENDS_STALE_SECONDS)
	{
		return false;
	}
	int slots[LEGENDS_MAX];
	bool canFight[LEGENDS_MAX];
	for (int i = 0; i < g_iLegendCount; i++)
	{
		slots[i] = g_Legends[i].slot;
		canFight[i] = Poll_CanFight(g_Legends[i]);
	}
	int index = Legends_PickIndex(slots, canFight, g_iLegendCount, g_iLastSlot, GetURandomInt());
	if (index == -1)
	{
		return false;
	}
	out = g_Legends[index];
	return true;
}

/** A beaten legend to fight again: a random one, not the one this server fought last. False when none can. */
static bool Poll_PickRematch(Legend out)
{
	if (g_iRematchCount == 0 || g_fPolledAt <= 0.0 || GetEngineTime() - g_fPolledAt > LEGENDS_STALE_SECONDS)
	{
		return false;
	}
	int slots[LEGENDS_MAX];
	bool canFight[LEGENDS_MAX];
	for (int i = 0; i < g_iRematchCount; i++)
	{
		slots[i] = g_Rematches[i].slot;
		canFight[i] = Poll_CanFight(g_Rematches[i]);
	}
	int index = Legends_PickIndex(slots, canFight, g_iRematchCount, g_iLastSlot, GetURandomInt());
	if (index == -1)
	{
		return false;
	}
	out = g_Rematches[index];
	return true;
}

/**
 * The next legend of a wave or of the neutral cadence and its `origin` (LEGENDS_ORIGIN_*): one still to
 * beat, or a rematch with a beaten one (#1715), always the latter when every legend is beaten.
 */
bool Poll_PickNext(Legend out, int &origin)
{
	bool standing = Poll_Pick(out);
	if (Legends_RematchDue(standing, g_iRematchCount, GetURandomInt(), LEGENDS_REMATCH_PERCENT))
	{
		Legend rematch;
		if (Poll_PickRematch(rematch))
		{
			out = rematch;
			origin = LEGENDS_ORIGIN_REMATCH;
			return true;
		}
	}
	origin = LEGENDS_ORIGIN_POOL;
	return standing;
}

/** The legend with `id` can still be fought again. */
static bool Poll_HasRematch(const char[] id)
{
	for (int i = 0; i < g_iRematchCount; i++)
	{
		if (StrEqual(g_Rematches[i].id, id))
		{
			return true;
		}
	}
	return false;
}

/** After a poll: each legend robot on this server leaves when its legend is beaten or asleep. */
static void Poll_CheckBoss()
{
	for (int slot = 0; slot < MAX_LEGENDS_ACTIVE; slot++)
	{
		if (g_iBoss[slot] == 0)
		{
			continue;
		}
		if (g_iBossOrigin[slot] == LEGENDS_ORIGIN_REMATCH)
		{
			// Beaten for good: only a new roster or the event's end sends it away (#1715).
			if (!Poll_HasRematch(g_Boss[slot].id))
			{
				Fight_Despawn(slot, "has left the fight");
			}
			continue;
		}
		int index = Poll_Find(g_Boss[slot].id);
		if (index == -1)
		{
			Fight_Despawn(slot, "has left the fight");
			continue;
		}
		if (g_Legends[index].health <= 0)
		{
			Fight_Despawn(slot, "has been defeated across the servers");
			continue;
		}
		Legend current;
		current = g_Boss[slot];
		current.health = g_Legends[index].health;
		current.maxHealth = g_Legends[index].maxHealth;
		strcopy(current.phase, sizeof(current.phase), g_Legends[index].phase);
		strcopy(current.phaseLabel, sizeof(current.phaseLabel), g_Legends[index].phaseLabel);
		g_Boss[slot] = current;
	}
}

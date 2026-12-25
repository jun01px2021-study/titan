// titan-api: the items in the loadouts and the skins this server has saved (snapshot_cache.sp), without the players,
// for a plugin that has to know what is worn here before those players are back (titan-effects/worn.sp,
// titan-cosmetics/skin_offered.sp, #1690).

#define SAVED_ITEMS "SELECT v.path, v.value, MAX(c.fetched_at) FROM snapshot_cache c JOIN snapshot_values v ON v.steamid = c.steamid WHERE c.section = 'loadout' AND c.fetched_at > ? AND v.path LIKE 'loadout.slots.%.function' GROUP BY v.path, v.value ORDER BY 3 DESC"
/** '/' is the character behind '.', so the range is every path below "cosmetics.skins", on the primary key. */
#define SAVED_SKINS "SELECT v.path, v.value, MAX(c.fetched_at) FROM snapshot_cache c JOIN snapshot_values v ON v.steamid = c.steamid WHERE c.section = 'cosmetics' AND c.fetched_at > ? AND v.path >= 'cosmetics.skins.' AND v.path < 'cosmetics.skins/' AND v.value <> '' GROUP BY v.path, v.value ORDER BY 3 DESC"

void SavedItems_RegisterNatives()
{
	CreateNative("TitanAPI_ReadSavedItems", Native_ReadSavedItems);
	CreateNative("TitanAPI_ReadSavedSkins", Native_ReadSavedSkins);
}

/** Unix time of the oldest saved copy of `section`, `now` when none is saved, 0 when it cannot be read. */
static int SavedItems_Oldest(const char[] section, int now)
{
	DBStatement stmt = Store_Prepare("SELECT MIN(fetched_at) FROM snapshot_cache WHERE section = ?");
	if (stmt == null)
	{
		return 0;
	}
	SQL_BindParamString(stmt, 0, section, false);
	int oldest = 0;
	if (Store_Exec(stmt))
	{
		oldest = SQL_FetchRow(stmt) && !SQL_IsFieldNull(stmt, 0) ? SQL_FetchInt(stmt, 0) : now;
	}
	delete stmt;
	return oldest;
}

public any Native_ReadSavedItems(Handle plugin, int numParams)
{
	return SavedItems_Read(plugin, "loadout", SAVED_ITEMS);
}

public any Native_ReadSavedSkins(Handle plugin, int numParams)
{
	return SavedItems_Read(plugin, "cosmetics", SAVED_SKINS);
}

/** Both natives: (callback, since). */
static int SavedItems_Read(Handle plugin, const char[] section, const char[] query)
{
	Function callback = GetNativeFunction(1);
	int since = GetNativeCell(2);
	int oldest = g_DB == null ? 0 : SavedItems_Oldest(section, GetTime());
	if (oldest == 0)
	{
		return 0;
	}
	DBStatement stmt = Store_Prepare(query);
	if (stmt == null)
	{
		return 0;
	}
	SQL_BindParamInt(stmt, 0, since);
	if (!Store_Exec(stmt))
	{
		delete stmt;
		return 0;
	}
	char path[PATH_LEN], value[VALUE_LEN];
	while (SQL_FetchRow(stmt))
	{
		SQL_FetchString(stmt, 0, path, sizeof(path));
		SQL_FetchString(stmt, 1, value, sizeof(value));
		Call_StartFunction(plugin, callback);
		Call_PushString(path);
		Call_PushString(value);
		Call_PushCell(SQL_FetchInt(stmt, 2));
		Call_Finish();
	}
	delete stmt;
	return oldest;
}

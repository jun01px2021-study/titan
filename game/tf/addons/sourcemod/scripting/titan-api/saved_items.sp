// titan-api: the items in the loadouts this server has saved (snapshot_cache.sp), without the players, for a
// plugin that has to know what is worn here before those players are back (titan-effects/worn.sp, #1690).

void SavedItems_RegisterNatives()
{
	CreateNative("TitanAPI_ReadSavedItems", Native_ReadSavedItems);
}

/** Unix time of the oldest saved loadout, `now` when none is saved, 0 when it cannot be read. */
static int SavedItems_Oldest(int now)
{
	DBStatement stmt = Store_Prepare("SELECT MIN(fetched_at) FROM snapshot_cache WHERE section = 'loadout'");
	if (stmt == null)
	{
		return 0;
	}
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
	Function callback = GetNativeFunction(1);
	int since = GetNativeCell(2);
	int oldest = g_DB == null ? 0 : SavedItems_Oldest(GetTime());
	if (oldest == 0)
	{
		return 0;
	}
	DBStatement stmt = Store_Prepare("SELECT v.path, v.value, MAX(c.fetched_at) FROM snapshot_cache c JOIN snapshot_values v ON v.steamid = c.steamid WHERE c.section = 'loadout' AND c.fetched_at > ? AND v.path LIKE 'loadout.slots.%.function' GROUP BY v.path, v.value ORDER BY 3 DESC");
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

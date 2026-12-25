// titan-effects: the files of the items worn on this server (titantf/titan#1848,
// #1690). This remembers the files of the items players here really have equipped
// and puts them in the downloads table: at once for players who join later on
// this map, and at every map start until nobody here has worn the item for
// WORN_DAYS days. TF2 fetches the files of a join one by one, so a first join
// waits for the items of this server only, not for every item of the shop:
// titan-server (content.sp) leaves the item folders of
// configs/titan/content-defaults.txt to this list once it covers WORN_DAYS days.
// Voice lines that rest today (voice.sp) are remembered, but not offered.
//
// The files come from the live loadouts (Cache_Load), so nothing reads the
// snapshot database at map start. They are kept in WORN_FILE without player
// data: "since <unix time>", then "<unix time last worn> <path under tf/>" per
// line. A file without the "since" line is filled once from the loadouts this
// server has cached.
//
// Clients fetch the files from sv_downloadurl, which serves the whole pack; the
// server needs no copy (as g_FastDlSounds in voice.sp). The log line counts
// those it lacks. OnConfigsExecuted runs after every plugin's OnMapStart, so
// the default list is in the table already and a file on it is not counted twice.

#define WORN_FILE "data/titan-worn-content.txt"
/** The most files kept, so a first join stays short (#1690). */
#define WORN_MAX_FILES 1024
/** Places in the downloads table (8,192) left free for the website list and other plugins. */
#define WORN_HEADROOM 256
/** A file worn again moves its time at most this often (seconds). */
#define WORN_REFRESH 3600

/** Path under tf/ -> unix time a player here last had the item equipped. */
static StringMap s_WornFiles;
/** "<kind>|<item function>" looked at on this map. */
static StringMap s_WornSeen;
static bool s_bWornDirty;
/** Unix time from when on the list knows every item worn here. */
static int s_iWornSince;

static void Worn_DataFile(char[] path, int maxlen)
{
	BuildPath(Path_SM, path, maxlen, WORN_FILE);
}

void Worn_Init()
{
	s_WornFiles = new StringMap();
	s_WornSeen = new StringMap();
	char line[PLATFORM_MAX_PATH + 16], path[PLATFORM_MAX_PATH];
	Worn_DataFile(path, sizeof(path));
	int now = GetTime();
	int at;
	File file = OpenFile(path, "r");
	while (file != null && s_WornFiles.Size < WORN_MAX_FILES && file.ReadLine(line, sizeof(line)))
	{
		TrimString(line);
		if (WornPure_Parse(line, now, at, path, sizeof(path)))
		{
			s_WornFiles.SetValue(path, at);
		}
		else if (WornPure_Since(line, now, at))
		{
			s_iWornSince = at;
		}
	}
	delete file;
	if (s_iWornSince == 0)
	{
		s_iWornSince = Worn_FromCache(now);
		s_bWornDirty = true;
		Worn_Save();
		LogMessage("content-worn: %d files remembered from the cached loadouts, which go back %d days",
			s_WornFiles.Size, (now - s_iWornSince) / 86400);
	}
}

/**
 * Once per server: remembers the items of the loadouts titan-api has cached (table snapshot_cache of its
 * local database). Returns the unix time of the oldest one, or `now` when there is none.
 */
static int Worn_FromCache(int now)
{
	char error[256], query[512];
	Database db = SQLite_UseDatabase("titan_local", error, sizeof(error));
	if (db == null)
	{
		LogError("Cannot read the cached loadouts: %s", error);
		return now;
	}
	int since = now;
	DBResultSet rows = SQL_Query(db, "SELECT MIN(fetched_at) FROM snapshot_cache WHERE section = 'loadout'");
	if (rows != null && rows.FetchRow() && !rows.IsFieldNull(0))
	{
		since = rows.FetchInt(0);
	}
	delete rows;
	FormatEx(query, sizeof(query),
		"SELECT v.path, v.value, MAX(c.fetched_at) FROM snapshot_cache c JOIN snapshot_values v ON v.steamid = c.steamid WHERE c.section = 'loadout' AND c.fetched_at > %d AND v.path LIKE 'loadout.slots.%%.function' GROUP BY v.path, v.value ORDER BY 3 DESC",
		now - WORN_DAYS * 86400);
	rows = SQL_Query(db, query);
	if (rows == null)
	{
		SQL_GetError(db, error, sizeof(error));
		LogError("Cannot read the cached loadouts: %s", error);
		delete db;
		return now;
	}
	char slot[PLATFORM_MAX_PATH], itemFunction[PLATFORM_MAX_PATH], path[PLATFORM_MAX_PATH];
	ArrayList files = new ArrayList(ByteCountToCells(PLATFORM_MAX_PATH));
	while (rows.FetchRow())
	{
		rows.FetchString(0, slot, sizeof(slot));
		rows.FetchString(1, itemFunction, sizeof(itemFunction));
		files.Clear();
		Worn_SlotFiles(slot[14], itemFunction, files); // behind "loadout.slots."
		for (int i = 0; i < files.Length; i++)
		{
			files.GetString(i, path, sizeof(path));
			Worn_Remember(path, rows.FetchInt(2));
		}
	}
	delete files;
	delete rows;
	delete db;
	s_WornSeen.Clear(); // these were not seen on this map
	return since;
}

/** The files of the item in a loadout slot, "<slot>.function". */
static void Worn_SlotFiles(const char[] slot, const char[] itemFunction, ArrayList files)
{
	switch (WornPure_SlotKind(slot))
	{
		case WornKind_Sprite: Worn_Sprite(itemFunction, files);
		case WornKind_Trail:
		{
			if (Worn_IsNew("trail", itemFunction))
			{
				Worn_Material(itemFunction, files);
			}
		}
		case WornKind_Battle: Worn_Sound("battle", itemFunction, BATTLECALL_DIR_FORMAT, files);
		case WornKind_Medic: Worn_Sound("medic", itemFunction, MEDICCRY_DIR_FORMAT, files);
		case WornKind_Death: Worn_Sound("death", itemFunction, DEATHCRY_DIR_FORMAT, files);
		case WornKind_Taunt: Worn_Sound("taunt", itemFunction, TAUNT_DIR_FORMAT, files);
		case WornKind_Uber: Worn_Sound("uber", itemFunction, UBER_DIR_FORMAT, files);
	}
}

/** Writes the list when it changed: a new file first, so a crash never leaves half a list. */
void Worn_Save()
{
	if (!s_bWornDirty)
	{
		return;
	}
	s_bWornDirty = false;
	char path[PLATFORM_MAX_PATH], part[PLATFORM_MAX_PATH], entry[PLATFORM_MAX_PATH];
	Worn_DataFile(path, sizeof(path));
	FormatEx(part, sizeof(part), "%s.new", path);
	File file = OpenFile(part, "w");
	if (file == null)
	{
		LogError("Cannot write %s: worn items are forgotten at the next restart", part);
		return;
	}
	file.WriteLine("since %d", s_iWornSince);
	StringMapSnapshot keys = s_WornFiles.Snapshot();
	int at;
	for (int i = 0; i < keys.Length; i++)
	{
		keys.GetKey(i, entry, sizeof(entry));
		s_WornFiles.GetValue(entry, at);
		file.WriteLine("%d %s", at, entry);
	}
	delete keys;
	delete file;
	if (!RenameFile(path, part))
	{
		LogError("Cannot replace %s: worn items are forgotten at the next restart", path);
	}
}

/** The file is in this map's downloads table. */
static bool Worn_IsListed(const char[] path)
{
	int table = FindStringTable("downloadables");
	if (table == INVALID_STRING_TABLE)
	{
		return false;
	}
	// "Not found" is -1 or 65535, depending on the game.
	int found = FindStringIndex(table, path);
	return found >= 0 && found < GetStringTableNumStrings(table);
}

/** Puts a file in the downloads table; false when there is no room to spare. */
static bool Worn_Offer(const char[] path)
{
	int table = FindStringTable("downloadables");
	if (table == INVALID_STRING_TABLE
		|| GetStringTableNumStrings(table) + WORN_HEADROOM >= GetStringTableMaxStrings(table))
	{
		return false;
	}
	AddFileToDownloadsTable(path);
	return true;
}

/** Map start, after the default list: offer the remembered files, forget the old ones. */
void Worn_OnConfigsExecuted()
{
	char path[PLATFORM_MAX_PATH];
	int now = GetTime();
	int at, listed, added, missing, resting;
	StringMapSnapshot keys = s_WornFiles.Snapshot();
	for (int i = 0; i < keys.Length; i++)
	{
		keys.GetKey(i, path, sizeof(path));
		s_WornFiles.GetValue(path, at);
		if (WornPure_IsOld(at, now))
		{
			s_WornFiles.Remove(path);
			s_bWornDirty = true;
		}
		else if (Voice_IsResting(path))
		{
			resting++;
		}
		else if (Worn_IsListed(path))
		{
			listed++;
		}
		else if (Worn_Offer(path))
		{
			added++;
			if (!Titan_ServerHasFile(path))
			{
				missing++;
			}
		}
	}
	delete keys;
	int table = FindStringTable("downloadables");
	LogMessage("content-worn: %d of %d files worn here in the last %d days in the downloads table, %d of them added now (%d not on this server, players get them from FastDL), %d voice lines rest today; %d files in the whole table",
		listed + added, s_WornFiles.Size, WORN_DAYS, added, missing, resting,
		table == INVALID_STRING_TABLE ? 0 : GetStringTableNumStrings(table));
}

void Worn_OnMapEnd()
{
	s_WornSeen.Clear();
	Worn_Save();
}

/** True the first time an equipped item is seen on this map. */
static bool Worn_IsNew(const char[] kind, const char[] itemFunction)
{
	if (itemFunction[0] == '\0')
	{
		return false;
	}
	char key[PLATFORM_MAX_PATH + 16];
	FormatEx(key, sizeof(key), "%s|%s", kind, itemFunction);
	return s_WornSeen.SetValue(key, true, false);
}

static void Worn_Material(const char[] material, ArrayList files)
{
	char texture[PLATFORM_MAX_PATH];
	if (WornPure_Texture(material, texture, sizeof(texture)))
	{
		files.PushString(material);
		files.PushString(texture);
	}
}

/** An emote or a spray: both use the emote sprites. */
static void Worn_Sprite(const char[] itemFunction, ArrayList files)
{
	if (Worn_IsNew("sprite", itemFunction) && Voice_IsSafeName(itemFunction))
	{
		char material[PLATFORM_MAX_PATH];
		FormatEx(material, sizeof(material), "%s%s.vmt", EMOTE_SPRITE_DIR, itemFunction);
		Worn_Material(material, files);
	}
}

static void Worn_Sound(const char[] kind, const char[] itemFunction, const char[] dirFormat, ArrayList files)
{
	if (Worn_IsNew(kind, itemFunction))
	{
		Voice_Files(kind, itemFunction, dirFormat, files);
	}
}

/** Remembers a file; true when it was not remembered yet. */
static bool Worn_Remember(const char[] path, int now)
{
	int at;
	if (s_WornFiles.GetValue(path, at))
	{
		if (now - at >= WORN_REFRESH)
		{
			s_WornFiles.SetValue(path, now);
			s_bWornDirty = true;
		}
		return false;
	}
	if (s_WornFiles.Size >= WORN_MAX_FILES || !WornPure_IsItemFile(path))
	{
		return false;
	}
	s_WornFiles.SetValue(path, now);
	s_bWornDirty = true;
	return true;
}

/** The loadout of a player was read (cache.sp): look at the items not seen on this map. */
void Worn_Note(int client)
{
	ArrayList files = new ArrayList(ByteCountToCells(PLATFORM_MAX_PATH));
	for (int i = 0; i < EFFECT_SLOTS; i++)
	{
		Worn_Sprite(g_sEmote[client][i], files);
		Worn_Sprite(g_sSpray[client][i], files);
		Worn_Sound("battle", g_sBattleCall[client][i], BATTLECALL_DIR_FORMAT, files);
	}
	if (Worn_IsNew("trail", g_sTrail[client]))
	{
		Worn_Material(g_sTrail[client], files);
	}
	Worn_Sound("medic", g_sMedicCry[client], MEDICCRY_DIR_FORMAT, files);
	Worn_Sound("mention", g_sMentionSound[client], MENTION_DIR_FORMAT, files);
	Worn_Sound("death", g_sDeathCry[client], DEATHCRY_DIR_FORMAT, files);
	Worn_Sound("taunt", g_sTaunt[client], TAUNT_DIR_FORMAT, files);
	Worn_Sound("uber", g_sUbercharge[client], UBER_DIR_FORMAT, files);

	char path[PLATFORM_MAX_PATH];
	int now = GetTime();
	bool found = false;
	for (int i = 0; i < files.Length; i++)
	{
		files.GetString(i, path, sizeof(path));
		if (Worn_Remember(path, now))
		{
			found = true;
			if (!Voice_IsResting(path) && !Worn_IsListed(path))
			{
				Worn_Offer(path);
			}
		}
	}
	delete files;
	if (found)
	{
		Worn_Save();
	}
}

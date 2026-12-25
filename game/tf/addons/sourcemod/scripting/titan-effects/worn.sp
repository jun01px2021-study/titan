// titan-effects: files of worn items that are not default Titan content
// (titantf/titan#1848). configs/titan/content-defaults.txt leaves out the items
// nobody wore when it was made (#1690), so an item somebody equips later was
// seen and heard only by players with Titan Desktop. This remembers the files
// of the items players on this server really have equipped and puts them in the
// downloads table: at once for players who join later on this map, and at every
// map start until nobody here has worn the item for WORN_DAYS days.
//
// The files come from the live loadouts (Cache_Load), so nothing reads the
// snapshot database at map start. They are kept in WORN_FILE, "<unix time last
// worn> <path under tf/>" per line, without player data.
//
// Clients fetch the files from sv_downloadurl, which serves the whole pack; the
// server needs no copy (as g_FastDlSounds in voice.sp). The log line counts
// those it lacks. OnConfigsExecuted runs after every plugin's OnMapStart, so
// the default list is in the table already and a file on it is not counted twice.

#define WORN_FILE "data/titan-worn-content.txt"
/** The most files kept, so a first join stays short (#1690). */
#define WORN_MAX_FILES 512
/** Places in the downloads table (8,192) left free for the website list and other plugins. */
#define WORN_HEADROOM 256
/** A file worn again moves its time at most this often (seconds). */
#define WORN_REFRESH 3600

/** Path under tf/ -> unix time a player here last had the item equipped. */
static StringMap s_WornFiles;
/** "<kind>|<item function>" looked at on this map. */
static StringMap s_WornSeen;
static bool s_bWornDirty;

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
	File file = OpenFile(path, "r");
	if (file == null)
	{
		return; // nothing remembered yet
	}
	int now = GetTime();
	int at;
	while (s_WornFiles.Size < WORN_MAX_FILES && file.ReadLine(line, sizeof(line)))
	{
		TrimString(line);
		if (WornPure_Parse(line, now, at, path, sizeof(path)))
		{
			s_WornFiles.SetValue(path, at);
		}
	}
	delete file;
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
	int at, listed, added, missing;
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
	LogMessage("content-worn: %d of %d files worn here in the last %d days in the downloads table, %d of them added now (%d not on this server, players get them from FastDL)",
		listed + added, s_WornFiles.Size, WORN_DAYS, added, missing);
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

/** Remembers a file; true when it was not remembered and not in the downloads table yet. */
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
	if (s_WornFiles.Size >= WORN_MAX_FILES || !WornPure_IsItemFile(path) || Worn_IsListed(path))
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
			Worn_Offer(path);
			found = true;
		}
	}
	delete files;
	if (found)
	{
		Worn_Save();
	}
}

// titan-effects: the files of the items worn on this server (titantf/titan#1848,
// #1690). This remembers the files of the items players here really have equipped
// and, at every map start, puts the last used of them in the downloads table. TF2
// fetches the files of a join one by one before the player is in, so there is only
// room for a few (WornPure_Room); the others are seen and heard by players with
// Titan Launcher, which installs all of them. An item somebody uses is among the
// first on the next map (Worn_Used). titan-server (content.sp) leaves the item
// folders and the AFK designs of configs/titan/content-defaults.txt to this list,
// and voice.sp the sounds of its own list.
// Voice lines that rest today (voice.sp) are remembered, but not offered.
//
// The files come from the live loadouts (Cache_Load), so nothing reads the
// snapshot database at map start. They are kept in WORN_FILE without player
// data: "since <unix time>", "kinds <WORN_KINDS>", then "<unix time last worn>
// <path under tf/>" per line. A list without these two lines, or with an older
// number of kinds, is filled once from the loadouts this server has saved
// (TitanAPI_ReadSavedItems).
//
// Clients fetch the files from sv_downloadurl. This server has a copy of each,
// but for g_FastDlSounds in voice.sp; one it lacks is on no host, so nobody has to
// ask for it: it is left out, and the log line counts it. OnConfigsExecuted runs after every plugin's OnMapStart, so
// the default list is in the table already and a file on it is not counted twice.

#define WORN_FILE "data/titan-worn-content.txt"
/** The most files remembered. */
#define WORN_MAX_FILES 1024
/** Places in the downloads table (8,192) left free for the website list and other plugins. */
#define WORN_HEADROOM 256
/** Equipped is not used: that moves the time of a file only this often (seconds, less than WORN_DAYS). */
#define WORN_REFRESH 172800

/** Path under tf/ -> unix time a player here last had the item equipped. */
static StringMap s_WornFiles;
/** "<kind>|<item function>" looked at on this map. */
static StringMap s_WornSeen;
static bool s_bWornDirty;
/** Unix time from when on the list knows every item worn here; 0 until Worn_FillOnce. */
static int s_iWornSince;
/** The WORN_KINDS the list was filled with. */
static int s_iWornKinds;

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
		else if (WornPure_Kinds(line, at))
		{
			s_iWornKinds = at;
		}
	}
	delete file;
}

/**
 * Once per server and WORN_KINDS: remembers the items of the loadouts titan-api has saved, so the list covers the last days
 * at once. Does nothing while titan-api cannot answer (it may load after this plugin).
 */
void Worn_FillOnce()
{
	if (s_iWornKinds >= WORN_KINDS
		|| GetFeatureStatus(FeatureType_Native, "TitanAPI_ReadSavedItems") != FeatureStatus_Available)
	{
		return;
	}
	int now = GetTime();
	int since = TitanAPI_ReadSavedItems(Worn_OnSavedItem, now - WORN_DAYS * 86400);
	s_WornSeen.Clear(); // these were not seen on this map
	if (since <= 0)
	{
		return;
	}
	if (s_iWornSince == 0 || since < s_iWornSince)
	{
		s_iWornSince = since;
	}
	s_iWornKinds = WORN_KINDS;
	s_bWornDirty = true;
	Worn_Save();
	LogMessage("content-worn: %d files remembered from the saved loadouts, which go back %d days",
		s_WornFiles.Size, (now - since) / 86400);
}

static void Worn_OnSavedItem(const char[] path, const char[] itemFunction, int savedAt)
{
	char file[PLATFORM_MAX_PATH];
	ArrayList files = new ArrayList(ByteCountToCells(PLATFORM_MAX_PATH));
	Worn_SlotFiles(path[14], itemFunction, files); // behind "loadout.slots."
	for (int i = 0; i < files.Length; i++)
	{
		files.GetString(i, file, sizeof(file));
		Worn_Remember(file, savedAt);
	}
	delete files;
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
		case WornKind_Mention: Worn_Sound("mention", itemFunction, MENTION_DIR_FORMAT, files);
		case WornKind_Afk: Worn_Afk(itemFunction, files);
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
	if (s_iWornSince > 0)
	{
		file.WriteLine("since %d", s_iWornSince);
	}
	if (s_iWornKinds > 0)
	{
		file.WriteLine("kinds %d", s_iWornKinds);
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
bool Worn_IsListed(const char[] path)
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

/** A remembered file that is not in the downloads table; `key` first, ArrayList.Sort looks at it. */
enum struct WornWaiting
{
	int key;
	char path[PLATFORM_MAX_PATH];
}

/** Offers the first of the waiting files while there is room; a material brings its texture. Returns how many. */
static int Worn_OfferFirst(ArrayList waiting, int room, int &missing)
{
	WornWaiting file;
	char texture[PLATFORM_MAX_PATH];
	int added;
	waiting.Sort(Sort_Descending, Sort_Integer);
	for (int i = 0; i < waiting.Length && added < room; i++)
	{
		waiting.GetArray(i, file);
		if (!Titan_ServerHasFile(file.path) && !Voice_IsFastDl(file.path))
		{
			missing++;
			continue;
		}
		if (!Worn_Offer(file.path))
		{
			break;
		}
		added++;
		if (WornPure_Texture(file.path, texture, sizeof(texture)) && Titan_ServerHasFile(texture) && Worn_Offer(texture))
		{
			added++;
		}
	}
	return added;
}

/** Map start, after the default list: offer the files used last, forget the old ones. */
void Worn_OnConfigsExecuted()
{
	char path[PLATFORM_MAX_PATH];
	int now = GetTime();
	int at, listed, missing, resting;
	Worn_FillOnce();
	if (s_iWornSince == 0)
	{
		s_iWornSince = now; // no saved loadouts to read: the list starts to count now
		s_iWornKinds = WORN_KINDS;
		s_bWornDirty = true;
	}
	WornWaiting file;
	ArrayList waiting = new ArrayList(sizeof(WornWaiting));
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
		else if (!WornPure_IsTexture(path))
		{
			file.key = WornPure_Key(path, at, Voice_IsFastDl(path));
			strcopy(file.path, sizeof(WornWaiting::path), path);
			waiting.PushArray(file);
		}
	}
	delete keys;
	int table = FindStringTable("downloadables");
	int room = WornPure_Room(table == INVALID_STRING_TABLE ? 0 : GetStringTableNumStrings(table));
	int added = Worn_OfferFirst(waiting, room, missing);
	delete waiting;
	LogMessage("content-worn: %d of %d files worn here in the last %d days in the downloads table, %d of them added now (%d left out: on no server), room for %d, %d voice lines rest today; %d files in the whole table",
		listed + added, s_WornFiles.Size, WORN_DAYS, added, missing, room, resting,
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

/** The design over an AFK player; the moon is offered to everyone (afk_sprite.sp). */
static void Worn_Afk(const char[] itemFunction, ArrayList files)
{
	char material[PLATFORM_MAX_PATH];
	if (Worn_IsNew("afk", itemFunction) && AfkSprite_Material(itemFunction, material, sizeof(material)))
	{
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

/** Our own spawn and dispenser music that only FastDL has; the big tracks stay with Titan Launcher. */
static void Worn_Music(const char[] itemFunction, const char[] dirFormat, ArrayList files)
{
	char path[PLATFORM_MAX_PATH];
	FormatEx(path, sizeof(path), dirFormat, itemFunction);
	if (Worn_IsNew("music", path))
	{
		Format(path, sizeof(path), "sound/%s", path);
		if (Voice_IsFastDl(path))
		{
			files.PushString(path);
		}
	}
}

/** An item was shown: its file is among the first that the next map offers. */
void Worn_Used(const char[] path)
{
	int at;
	if (WornPure_IsItemFile(path) && (s_WornFiles.Size < WORN_MAX_FILES || s_WornFiles.GetValue(path, at)))
	{
		s_WornFiles.SetValue(path, GetTime());
		s_bWornDirty = true;
	}
}

/** ... or heard. */
void Worn_UsedSound(const char[] sound)
{
	char path[PLATFORM_MAX_PATH];
	FormatEx(path, sizeof(path), "sound/%s", sound);
	Worn_Used(path);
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

/**
 * The loadout of a player was read (cache.sp): remember the items not seen on this map. The next map offers
 * them: added now they would only make the joins of this map longer (#1690).
 */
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
	Worn_Afk(g_sAfkSprite[client], files);
	Worn_Sound("medic", g_sMedicCry[client], MEDICCRY_DIR_FORMAT, files);
	Worn_Sound("mention", g_sMentionSound[client], MENTION_DIR_FORMAT, files);
	Worn_Sound("death", g_sDeathCry[client], DEATHCRY_DIR_FORMAT, files);
	Worn_Sound("taunt", g_sTaunt[client], TAUNT_DIR_FORMAT, files);
	Worn_Sound("uber", g_sUbercharge[client], UBER_DIR_FORMAT, files);
	Worn_Music(g_sSpawnMusic[client], "Titan2.1/Content/Items/78/%s.mp3", files);
	Worn_Music(g_sDispenserTheme[client], "Titan2.1/Content/Items/22/%s.mp3", files);

	char path[PLATFORM_MAX_PATH];
	int now = GetTime();
	bool found = false;
	for (int i = 0; i < files.Length; i++)
	{
		files.GetString(i, path, sizeof(path));
		found = Worn_Remember(path, now) || found;
	}
	delete files;
	if (found)
	{
		Worn_Save();
	}
}

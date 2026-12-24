// titan-mvm, own upgrade lists on Machine Attacks (#1675): reading the map's lists, and TF2's one combined list.
// Used by upgrade-lists.sp, which has the explanation.

/* ------------------------------ reading the lists ------------------------- */

/** Finds the map's lists and puts all their upgrades in the pool. */
bool UpLists_ReadMap(char[] why, int size)
{
	char start[PLATFORM_MAX_PATH] = AUTO_STOCK_LIST; // TF2's own, when the map sets none at its start
	ArrayList paths = new ArrayList(ByteCountToCells(PLATFORM_MAX_PATH));
	UpLists_ReadLump(paths, start);
	char path[PLATFORM_MAX_PATH];
	int switches = paths.Length;
	g_iUpStart = UpPure_AddList(g_hUpAll, start);
	for (int i = 0; i < switches; i++)
	{
		paths.GetString(i, path, sizeof(path));
		UpPure_AddList(g_hUpAll, path);
	}
	delete paths;
	if (g_hUpAll.Length < 2)
	{
		strcopy(why, size, "the map does not switch between lists");
		return false;
	}
	UpList list;
	for (int i = 0; i < g_hUpAll.Length; i++)
	{
		g_hUpAll.GetArray(i, list, sizeof(list));
		if (!UpLists_ReadFile(list.path, i) || list.places.Length == 0)
		{
			FormatEx(why, size, "%s cannot be read", list.path);
			return false;
		}
	}
	int button = -1, signs = 0;
	while ((button = FindEntityByClassname(button, "func_button")) != -1)
	{
		signs += UpLists_SignList(button) != -1 ? 1 : 0;
	}
	if (signs == 0)
	{
		strcopy(why, size, "the signs are not known");
		return false;
	}
	if (g_hUpPool.Length > UPLISTS_POOL_MOST)
	{
		FormatEx(why, size, "%d upgrades together are too many", g_hUpPool.Length);
		return false;
	}
	return true;
}

/** Every list the map switches to, and the one its logic_auto sets when the map starts. */
void UpLists_ReadLump(ArrayList paths, char start[PLATFORM_MAX_PATH])
{
	char key[64], value[1024], path[PLATFORM_MAX_PATH];
	int count = EntityLump.Length();
	for (int i = 0; i < count; i++)
	{
		EntityLumpEntry entry = EntityLump.Get(i);
		int keys = entry.Length;
		bool first = false;
		int at = entry.FindKey("classname");
		if (at != -1)
		{
			entry.Get(at, _, _, value, sizeof(value));
			first = StrEqual(value, "logic_auto", false);
		}
		for (int k = 0; k < keys; k++)
		{
			entry.Get(k, key, sizeof(key), value, sizeof(value));
			if (!UpPure_PathIn(value, path, sizeof(path)))
			{
				continue;
			}
			paths.PushString(path);
			if (first)
			{
				start = path;
			}
		}
		delete entry;
	}
}

/** Reads a list as TF2 does: ItemUpgrades, then PlayerUpgrades, and an entry without all five keys ends a block. */
bool UpLists_ReadFile(const char[] path, int list)
{
	KeyValues kv = new KeyValues("upgrades");
	bool read = kv.ImportFromFile(path);
	if (read)
	{
		UpLists_ReadBlock(kv, "ItemUpgrades", AUTO_GROUP_ITEM, list);
		UpLists_ReadBlock(kv, "PlayerUpgrades", AUTO_GROUP_PLAYER, list);
	}
	delete kv;
	return read;
}

static void UpLists_ReadBlock(KeyValues kv, const char[] block, int group, int list)
{
	kv.Rewind();
	if (!kv.JumpToKey(block) || !kv.GotoFirstSubKey())
	{
		return;
	}
	UpEntry entry;
	do
	{
		if (!UpLists_ReadEntry(kv, group, entry))
		{
			return;
		}
		UpPure_AddEntry(g_hUpPool, g_hUpAll, list, entry);
	}
	while (kv.GotoNextKey());
}

/** The upgrade the file is at now. False when it does not have all five keys. */
bool UpLists_ReadEntry(KeyValues kv, int group, UpEntry entry)
{
	static const char required[][] = { "attribute", "icon", "increment", "cap", "cost" };
	for (int i = 0; i < sizeof(required); i++)
	{
		if (kv.GetDataType(required[i]) == KvData_None)
		{
			return false;
		}
	}
	kv.GetString("attribute", entry.attr, sizeof(entry.attr));
	kv.GetString("icon", entry.icon, sizeof(entry.icon));
	kv.GetString("increment", entry.increment, sizeof(entry.increment));
	kv.GetString("cap", entry.cap, sizeof(entry.cap));
	kv.GetString("cost", entry.cost, sizeof(entry.cost));
	kv.GetString("quality", entry.quality, sizeof(entry.quality));
	kv.GetString("tier", entry.tier, sizeof(entry.tier));
	entry.group = kv.GetNum("ui_group", group);
	return true;
}

/* ------------------------------ TF2's list -------------------------------- */

void UpLists_LoadFile(const char[] path)
{
	SDKCall(g_hUpLoad, g_pUpGame, path);
}

static int UpLists_GameCount()
{
	int count = LoadFromAddress(g_pUpGame + view_as<Address>(CARRY_AT_COUNT), NumberType_Int32);
	return count > 0 && count <= 1024 ? count : 0;
}

/** True when TF2's list has this upgrade at this place. */
static bool UpLists_GameHas(int at, const char[] attr)
{
	Address first = LoadFromAddress(g_pUpGame + view_as<Address>(CARRY_AT_DATA), NumberType_Int32);
	if (first == Address_Null || at >= UpLists_GameCount())
	{
		return false;
	}
	for (int i = 0; i < UPLIST_ATTR_LEN - 1; i++)
	{
		int letter = LoadFromAddress(first + view_as<Address>(at * CARRY_SIZE + i), NumberType_Int8) & 0xFF;
		if (letter != (attr[i] & 0xFF))
		{
			return false;
		}
		if (letter == 0)
		{
			return true;
		}
	}
	return true;
}

/** Writes the pool as an upgrade file. All in one block, so TF2 keeps the order. */
static bool UpLists_WritePool()
{
	ConVar port = FindConVar("hostport"); // two servers may share a folder
	FormatEx(g_sUpFile, sizeof(g_sUpFile), "%s/titan-upgrade-pool-%d.txt", UPLISTS_FOLDER, port == null ? 0 : port.IntValue);
	File file = OpenFile(g_sUpFile, "w");
	if (file == null)
	{
		return false;
	}
	UpEntry entry;
	file.WriteLine("// Every upgrade of this map's lists. titan-mvm writes it at each map start (#1675).");
	file.WriteLine("\"Upgrades\"\n{\n\t\"ItemUpgrades\"\n\t{");
	for (int i = 0; i < g_hUpPool.Length; i++)
	{
		g_hUpPool.GetArray(i, entry, sizeof(entry));
		file.WriteLine("\t\t\"%d\"\n\t\t{", i + 1);
		file.WriteLine("\t\t\t\"attribute\" \"%s\"", entry.attr);
		file.WriteLine("\t\t\t\"icon\" \"%s\"", entry.icon);
		file.WriteLine("\t\t\t\"increment\" \"%s\"\n\t\t\t\"cap\" \"%s\"\n\t\t\t\"cost\" \"%s\"", entry.increment, entry.cap, entry.cost);
		file.WriteLine("\t\t\t\"ui_group\" \"%d\"", entry.group);
		if (entry.quality[0] != '\0')
		{
			file.WriteLine("\t\t\t\"quality\" \"%s\"", entry.quality);
		}
		if (entry.tier[0] != '\0')
		{
			file.WriteLine("\t\t\t\"tier\" \"%s\"", entry.tier);
		}
		file.WriteLine("\t\t}");
	}
	file.WriteLine("\t}\n}");
	delete file;
	return true;
}

/**
 * Gives TF2 the pool, and checks with TF2's own reader that each place of each list is the same upgrade in the
 * pool. A player's game reads the lists with the same code. False, with the map's first list back, when not.
 */
bool UpLists_Prove(char[] why, int size)
{
	UpList list;
	bool good = UpLists_WritePool();
	if (!good)
	{
		FormatEx(why, size, "%s cannot be written", g_sUpFile);
	}
	if (good)
	{
		UpLists_LoadFile(g_sUpFile);
		// TF2 leaves out what it does not know, here and in every player's game.
		UpEntry entry;
		for (int i = 0; i < g_hUpPool.Length;)
		{
			g_hUpPool.GetArray(i, entry, sizeof(entry));
			if (UpLists_GameHas(i, entry.attr))
			{
				i++;
				continue;
			}
			UpPure_Drop(g_hUpPool, g_hUpAll, i);
		}
	}
	for (int i = 0; good && i < g_hUpAll.Length; i++)
	{
		g_hUpAll.GetArray(i, list, sizeof(list));
		if (list.path[0] == '\0')
		{
			continue; // only for !upgrades (upgrade-extended.sp)
		}
		UpLists_LoadFile(list.path);
		int count = UpLists_GameCount();
		good = count == list.places.Length && count > 0;
		for (int place = 0; good && place < count; place++)
		{
			UpEntry entry;
			g_hUpPool.GetArray(list.places.Get(place), entry, sizeof(entry));
			good = UpLists_GameHas(place, entry.attr);
		}
		if (!good)
		{
			FormatEx(why, size, "TF2 reads %d upgrades from %s, not the %d in the combined list", count, list.path, list.places.Length);
		}
	}
	if (good)
	{
		UpLists_LoadFile(g_sUpFile);
		good = UpLists_InPlace();
		if (!good)
		{
			strcopy(why, size, "TF2 did not take the combined list");
		}
	}
	if (!good)
	{
		g_hUpAll.GetArray(g_iUpStart, list, sizeof(list));
		UpLists_LoadFile(list.path);
	}
	return good;
}

static bool UpLists_InPlace()
{
	int count = g_hUpPool.Length;
	UpEntry entry;
	if (count == 0 || UpLists_GameCount() != count)
	{
		return false;
	}
	g_hUpPool.GetArray(count - 1, entry, sizeof(entry));
	return UpLists_GameHas(count - 1, entry.attr);
}

/** Something else gave TF2 another list: the pool goes back in, or the lists are off. */
bool UpLists_Keep()
{
	char why[PLATFORM_MAX_PATH + 96];
	if (g_bUpExt && UpExt_Own(why, sizeof(why)))
	{
		UpExt_Stop(why, true); // that list wins
		return false;
	}
	if (UpLists_InPlace())
	{
		return true;
	}
	UpLists_LoadFile(g_sUpFile);
	if (UpLists_InPlace())
	{
		LogMessage("upgrade lists: TF2 had another list, the combined one is back (#1675)");
		return true;
	}
	UpLists_TurnOff("TF2 lost the combined list");
	return false;
}

Action UpLists_Watch(Handle timer)
{
	return g_bUpOn && UpLists_Keep() ? Plugin_Continue : Plugin_Stop;
}

/** The map switches the list for everybody: its first list, a sign, or PREMIUM coming back after 30 seconds. */
public MRESReturn UpLists_OnMapSets(int rules, DHookParam params)
{
	return g_bUpOn && !g_bUpExt ? MRES_Supercede : MRES_Ignored;
}

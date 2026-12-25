// titan-mvm auto-upgrade data (titantf/titan#817): the station's upgrade list and the class plans.
// Used by autoupgrade.sp. The plans themselves: autoupgrade-steps.sp.

#define AUTO_STOCK_LIST "scripts/items/mvm_upgrades.txt"
#define AUTO_MAX_BUYS 40
#define AUTO_LIST_RETRY 10.0
/** Stands for a file name where each player has their own list. */
#define AUTO_POOL_PATH "each player's own lists"

#include "autoupgrade-lists.sp"
#include "autoupgrade-steps.sp"

enum struct AutoEntry
{
	char attr[AUTO_ATTR_LEN];
	int cost;
	int group;
	int lists;   // the lists that have it, one bit each (upgrade-lists.sp)
}

ArrayList g_hAutoList;          // the station's list: AutoEntry, in TF2's order (the upgrade index)
int g_iAutoListGen;             // goes up whenever g_hAutoList is read again
int g_iAutoListFor;             // whose list it is: a TFClassType, AUTO_LIST_SHARED or AUTO_LIST_UNKNOWN
int g_iAutoView = -1;           // what counts for the player whose cash is spent now: bits of AutoEntry.lists
static StringMap s_hAutoUnknown;   // the unknown lists named in the log on this map
static char s_sAutoListPath[PLATFORM_MAX_PATH];
static char s_sAutoListEvent[PLATFORM_MAX_PATH];
static float s_fAutoListRetry;

/** Forgets the last map's list and reads the plans again. */
void AutoUpgrade_DataOnMapStart()
{
	if (g_hAutoList == null)
	{
		g_hAutoList = new ArrayList(sizeof(AutoEntry));
		HookEventEx("upgrades_file_changed", AutoUpgrade_OnFileChanged);
	}
	s_sAutoListPath[0] = '\0';
	s_sAutoListEvent[0] = '\0';
	s_fAutoListRetry = 0.0;
	g_iAutoListFor = AUTO_LIST_SHARED;
	delete s_hAutoUnknown;
	s_hAutoUnknown = new StringMap();
	g_hAutoList.Clear();
	g_iAutoListGen++;
	AutoUpgrade_LoadPlans();
}

void AutoUpgrade_OnFileChanged(Event event, const char[] name, bool dontBroadcast)
{
	event.GetString("path", s_sAutoListEvent, sizeof(s_sAutoListEvent));
}

/**
 * The list the station uses now, read when it changed. KeyValues reads it through the game's file
 * system, as upgrade-menu.sp does: most Machine Attacks maps carry their lists inside the map file, and
 * reading those line by line gave nothing (#1327). TF2's own list is used only where the map names no
 * other: with another map list the upgrade indexes differ, so a list that cannot be read buys nothing.
 * It is tried again every AUTO_LIST_RETRY seconds. Where each player has their own list (upgrade-lists.sp, #1675)
 * it is every list of the map together, and g_iAutoView says which of them count for the player.
 */
bool AutoUpgrade_Refresh()
{
	char path[PLATFORM_MAX_PATH];
	if (UpLists_Ready())
	{
		FormatEx(path, sizeof(path), "%s (%d)", AUTO_POOL_PATH, UpLists_Gen());
		if (!StrEqual(path, s_sAutoListPath))
		{
			strcopy(s_sAutoListPath, sizeof(s_sAutoListPath), path);
			AutoUpgrade_ReadPool();
		}
		return g_hAutoList.Length > 0;
	}
	if (FindSendPropInfo("CTFGameRulesProxy", "m_pszCustomUpgradesFile") != -1)
	{
		GameRules_GetPropString("m_pszCustomUpgradesFile", path, sizeof(path));
	}
	if (path[0] == '\0')
	{
		strcopy(path, sizeof(path), s_sAutoListEvent);
	}
	if (path[0] == '\0')
	{
		strcopy(path, sizeof(path), AUTO_STOCK_LIST);
	}
	bool again = StrEqual(path, s_sAutoListPath);
	if (again && (g_hAutoList.Length > 0 || GetGameTime() < s_fAutoListRetry))
	{
		return g_hAutoList.Length > 0;
	}
	s_fAutoListRetry = GetGameTime() + AUTO_LIST_RETRY;
	strcopy(s_sAutoListPath, sizeof(s_sAutoListPath), path);
	g_iAutoListFor = AutoLists_Of(path);
	g_hAutoList.Clear();
	KeyValues kv = new KeyValues("upgrades");
	bool parsed = kv.ImportFromFile(path);
	if (parsed)
	{
		AutoUpgrade_ParseBlock(kv, "ItemUpgrades", AUTO_GROUP_ITEM);
		AutoUpgrade_ParseBlock(kv, "PlayerUpgrades", AUTO_GROUP_PLAYER);
	}
	delete kv;
	if (!again || g_hAutoList.Length > 0)
	{
		g_iAutoListGen++;
		AutoUpgrade_LogList(path, parsed);
	}
	return g_hAutoList.Length > 0;
}

/** Every upgrade of the map's lists, in the order of the combined one that TF2's server has. */
static void AutoUpgrade_ReadPool()
{
	AutoEntry entry;
	float increment;
	g_iAutoListFor = AUTO_LIST_SHARED; // nobody waits for a list: g_iAutoView leaves the other classes' ones out
	g_iAutoListGen++;
	g_hAutoList.Clear();
	for (int i = 0; i < UpLists_Count(); i++)
	{
		UpLists_Entry(i, entry.attr, sizeof(entry.attr), increment, entry.cost, entry.group, entry.lists);
		g_hAutoList.PushArray(entry);
	}
	LogMessage("autoupgrade: read %d upgrades from %s", g_hAutoList.Length, AUTO_POOL_PATH);
}

/** True when the upgrade is on a list that counts for the player whose cash is spent now. */
bool AutoUpgrade_Sees(AutoEntry entry)
{
	return (entry.lists & g_iAutoView) != 0;
}

/** Says which list is in use, or why it gave nothing. */
static void AutoUpgrade_LogList(const char[] path, bool parsed)
{
	if (g_hAutoList.Length > 0)
	{
		char buyers[16] = "every class";
		if (g_iAutoListFor != AUTO_LIST_SHARED)
		{
			strcopy(buyers, sizeof(buyers), "unknown");
		}
		if (g_iAutoListFor > AUTO_LIST_SHARED)
		{
			strcopy(buyers, sizeof(buyers), g_AutoClassNames[g_iAutoListFor]);
		}
		LogMessage("autoupgrade: read %d upgrades from %s (for: %s)", g_hAutoList.Length, path, buyers);
		if (g_iAutoListFor == AUTO_LIST_UNKNOWN && s_hAutoUnknown.SetValue(path, true, false))
		{
			LogMessage("autoupgrade: %s is an unknown list: only the class plans are bought from it (autoupgrade-lists.sp has the known ones)", path);
		}
		return;
	}
	char why[96];
	if (parsed)
	{
		strcopy(why, sizeof(why), "it has no ItemUpgrades or PlayerUpgrades entries");
	}
	else if (FileExists(path, true))
	{
		FormatEx(why, sizeof(why), "the file is there (%d bytes) but is not readable KeyValues", FileSize(path, true));
	}
	else
	{
		strcopy(why, sizeof(why), "no such file on the server, in its VPKs or in the map");
	}
	LogMessage("autoupgrade: read 0 upgrades from %s: %s (nothing is bought until it can be read; tried again every 10 s)", path, why);
}

/** For the log: "MA" for the Machine Attacks lists (mvm_pu*.txt, scripts/ma_pu), "stock" for TF2's, else "custom". */
void AutoUpgrade_ListKind(char[] out, int size)
{
	if (UpExt_On())
	{
		strcopy(out, size, "stock"); // with more after TF2's own ones: autoupgrade-extended.sp
	}
	else if (UpLists_On() || StrContains(s_sAutoListPath, "mvm_pu", false) != -1 || StrContains(s_sAutoListPath, "ma_pu", false) != -1)
	{
		strcopy(out, size, "MA");
	}
	else if (s_sAutoListPath[0] == '\0' || StrEqual(s_sAutoListPath, AUTO_STOCK_LIST, false))
	{
		strcopy(out, size, "stock");
	}
	else
	{
		strcopy(out, size, "custom");
	}
}

/** True when the station's list has the upgrade of a plan step, for the player whose cash is spent now. */
bool AutoUpgrade_ListHas(AutoStep step)
{
	int group = AutoUpgrade_GroupOf(step.slot);
	AutoEntry entry;
	for (int i = 0; i < g_hAutoList.Length; i++)
	{
		g_hAutoList.GetArray(i, entry);
		if (entry.group == group && AutoUpgrade_Sees(entry) && StrEqual(entry.attr, step.attr, false))
		{
			return true;
		}
	}
	return false;
}

/** As TF2 reads a block (and upgrade-menu.sp): an entry without all five keys ends the block. */
static void AutoUpgrade_ParseBlock(KeyValues kv, const char[] block, int group)
{
	if (!kv.JumpToKey(block))
	{
		return;
	}
	if (kv.GotoFirstSubKey())
	{
		static const char required[][] = { "attribute", "icon", "increment", "cap", "cost" };
		do
		{
			for (int i = 0; i < sizeof(required); i++)
			{
				if (kv.GetDataType(required[i]) == KvData_None)
				{
					kv.GoBack();
					kv.GoBack();
					return;
				}
			}
			AutoEntry entry;
			kv.GetString("attribute", entry.attr, sizeof(entry.attr));
			TrimString(entry.attr);
			entry.cost = kv.GetNum("cost");
			entry.group = kv.GetNum("ui_group", group);
			entry.lists = -1;
			g_hAutoList.PushArray(entry);
		}
		while (kv.GotoNextKey());
		kv.GoBack();
	}
	kv.GoBack();
}

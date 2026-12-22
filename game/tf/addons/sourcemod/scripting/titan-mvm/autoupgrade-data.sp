// titan-mvm auto-upgrade data (titantf/titan#817): the station's upgrade list and the class plans.
// Used by autoupgrade.sp.

#define AUTO_ATTR_LEN 64
#define AUTO_PLANS_FILE "configs/titan-mvm-autoupgrade.txt"
#define AUTO_STOCK_LIST "scripts/items/mvm_upgrades.txt"
#define AUTO_SLOT_PLAYER -1
#define AUTO_GROUP_ITEM 0
#define AUTO_GROUP_PLAYER 1
#define AUTO_MAX_BUYS 40
#define AUTO_LIST_RETRY 10.0

enum struct AutoEntry
{
	char attr[AUTO_ATTR_LEN];
	int cost;
	int group;
}

enum struct AutoStep
{
	int slot;
	char attr[AUTO_ATTR_LEN];
}

char g_AutoClassNames[][] = { "", "scout", "sniper", "soldier", "demoman", "medic", "heavy", "pyro", "spy", "engineer" };

// Keep in step with configs/titan-mvm-autoupgrade.txt (the reasons for each plan are there). Each class:
// the stock steps, then the Machine Attacks class-list steps (#1327), skipped where the list lacks them.
static const char s_AutoDefaultPlans[][] =
{
	"scout secondary effect bar recharge rate increased",
	"scout player health regen",
	"scout primary faster reload rate",
	"scout primary damage bonus",
	"scout player dmg taken from bullets reduced",
	"scout player dmg taken from blast reduced",
	"scout primary bullets per shot bonus",
	"scout primary weapon spread bonus",
	"scout player air dash count",
	"soldier primary faster reload rate",
	"soldier primary heal on kill",
	"soldier primary fire rate bonus",
	"soldier primary clip size upgrade atomic",
	"soldier primary rocket specialist",
	"soldier primary damage bonus",
	"soldier secondary increase buff duration",
	"soldier player dmg taken from blast reduced",
	"soldier player dmg taken from bullets reduced",
	"soldier player health regen",
	"soldier primary Blast radius increased",
	"soldier player rocket jump damage reduction",
	"pyro primary heal on kill",
	"pyro primary damage bonus",
	"pyro primary airblast pushback scale",
	"pyro primary weapon burn dmg increased",
	"pyro player dmg taken from bullets reduced",
	"pyro player health regen",
	"pyro player dmg taken from blast reduced",
	"pyro primary flame life bonus",
	"pyro primary airblast cost decreased",
	"pyro primary mult airblast refire time",
	"demoman secondary faster reload rate",
	"demoman secondary damage bonus",
	"demoman secondary heal on kill",
	"demoman secondary fire rate bonus",
	"demoman primary faster reload rate",
	"demoman player dmg taken from bullets reduced",
	"demoman player health regen",
	"demoman player dmg taken from blast reduced",
	"demoman secondary max pipebombs increased",
	"demoman secondary stickybomb charge rate",
	"demoman secondary Blast radius increased",
	"demoman player sticky arm time bonus",
	"heavy primary heal on kill",
	"heavy primary projectile penetration heavy",
	"heavy primary fire rate bonus",
	"heavy primary damage bonus",
	"heavy primary attack projectiles",
	"heavy player dmg taken from bullets reduced",
	"heavy player health regen",
	"heavy player dmg taken from blast reduced",
	"heavy primary minigun spinup time decreased",
	"heavy primary bullets per shot bonus",
	"heavy primary weapon spread bonus",
	"heavy player spunup_damage_resistance",
	"engineer pda engy sentry fire rate increased",
	"engineer pda engy building health bonus",
	"engineer player metal regen",
	"engineer pda engy disposable sentries",
	"engineer pda bidirectional teleport",
	"engineer pda engy dispenser radius increased",
	"engineer player dmg taken from blast reduced",
	"engineer player dmg taken from bullets reduced",
	"engineer player engy sentry damage bonus",
	"engineer player engy sentry radius increased",
	"engineer player build rate bonus",
	"engineer player Repair rate increased",
	"engineer player building cost reduction",
	"medic secondary generate rage on heal",
	"medic secondary healing mastery",
	"medic secondary ubercharge rate bonus",
	"medic secondary overheal expert",
	"medic secondary canteen specialist",
	"medic secondary uber duration bonus",
	"medic player dmg taken from bullets reduced",
	"medic player dmg taken from blast reduced",
	"medic secondary enables aoe heal",
	"medic player preserve ubercharge",
	"medic primary add uber charge on hit",
	"sniper primary explosive sniper shot",
	"sniper primary SRifle Charge rate increased",
	"sniper primary damage bonus",
	"sniper primary projectile penetration",
	"sniper secondary effect bar recharge rate increased",
	"sniper player health regen",
	"sniper player dmg taken from bullets reduced",
	"sniper primary sniper full charge damage bonus",
	"sniper primary headshot damage increase",
	"sniper player aiming no flinch",
	"spy melee armor piercing",
	"spy sapper robo sapper",
	"spy player health regen",
	"spy player dmg taken from bullets reduced",
	"spy secondary damage bonus",
	"spy player dmg taken from blast reduced",
	"spy player sapper damage bonus",
	"spy player sapper health bonus",
	"spy player cloak consume rate decreased"
};

ArrayList g_hAutoList;          // the station's list: AutoEntry, in TF2's order (the upgrade index)
ArrayList g_hAutoPlans[10];     // per TFClassType: AutoStep
int g_iAutoListGen;             // goes up whenever g_hAutoList is read again
static char s_sAutoListPath[PLATFORM_MAX_PATH];
static char s_sAutoListEvent[PLATFORM_MAX_PATH];
static float s_fAutoListRetry;

/** Forgets the last map's list and reads the plans again. */
void AutoUpgrade_DataOnMapStart()
{
	if (g_hAutoList == null)
	{
		g_hAutoList = new ArrayList(sizeof(AutoEntry));
		for (int i = 0; i < sizeof(g_hAutoPlans); i++)
		{
			g_hAutoPlans[i] = new ArrayList(sizeof(AutoStep));
		}
		HookEventEx("upgrades_file_changed", AutoUpgrade_OnFileChanged);
	}
	s_sAutoListPath[0] = '\0';
	s_sAutoListEvent[0] = '\0';
	s_fAutoListRetry = 0.0;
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
 * It is tried again every AUTO_LIST_RETRY seconds.
 */
bool AutoUpgrade_Refresh()
{
	char path[PLATFORM_MAX_PATH];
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

/** Says which list is in use, or why it gave nothing. */
static void AutoUpgrade_LogList(const char[] path, bool parsed)
{
	if (g_hAutoList.Length > 0)
	{
		LogMessage("autoupgrade: read %d upgrades from %s", g_hAutoList.Length, path);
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
	if (StrContains(s_sAutoListPath, "mvm_pu", false) != -1 || StrContains(s_sAutoListPath, "ma_pu", false) != -1)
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

/** True when the station's list has the upgrade of a plan step. */
bool AutoUpgrade_ListHas(AutoStep step)
{
	int group = step.slot == AUTO_SLOT_PLAYER ? AUTO_GROUP_PLAYER : AUTO_GROUP_ITEM;
	AutoEntry entry;
	for (int i = 0; i < g_hAutoList.Length; i++)
	{
		g_hAutoList.GetArray(i, entry);
		if (entry.group == group && StrEqual(entry.attr, step.attr, false))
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
			g_hAutoList.PushArray(entry);
		}
		while (kv.GotoNextKey());
		kv.GoBack();
	}
	kv.GoBack();
}

/** The plans file, or the built-in plans when the server has none. */
static void AutoUpgrade_LoadPlans()
{
	for (int i = 0; i < sizeof(g_hAutoPlans); i++)
	{
		g_hAutoPlans[i].Clear();
	}
	char path[PLATFORM_MAX_PATH], line[160];
	BuildPath(Path_SM, path, sizeof(path), AUTO_PLANS_FILE);
	int steps = 0;
	File file = OpenFile(path, "r");
	if (file != null)
	{
		while (!file.EndOfFile() && file.ReadLine(line, sizeof(line)))
		{
			steps += AutoUpgrade_AddStep(line) ? 1 : 0;
		}
		delete file;
	}
	if (steps == 0)
	{
		strcopy(path, sizeof(path), "the built-in plans");
		for (int i = 0; i < sizeof(s_AutoDefaultPlans); i++)
		{
			steps += AutoUpgrade_AddStep(s_AutoDefaultPlans[i]) ? 1 : 0;
		}
	}
	LogMessage("autoupgrade: has %d plan steps from %s", steps, path);
}

/** "<class> <slot> <attribute>"; blank lines and // comments are skipped. */
static bool AutoUpgrade_AddStep(const char[] text)
{
	char line[160], word[16];
	strcopy(line, sizeof(line), text);
	int comment = StrContains(line, "//");
	if (comment != -1)
	{
		line[comment] = '\0';
	}
	TrimString(line);
	if (line[0] == '\0')
	{
		return false;
	}
	int pos = BreakString(line, word, sizeof(word));
	int class = AutoUpgrade_ClassOf(word);
	int next = pos == -1 ? -1 : BreakString(line[pos], word, sizeof(word));
	int slot;
	if (class == 0 || next == -1 || !AutoUpgrade_SlotOf(word, slot))
	{
		LogError("autoupgrade: plan line skipped (want \"<class> <slot> <attribute>\"): %s", line);
		return false;
	}
	AutoStep step;
	step.slot = slot;
	strcopy(step.attr, sizeof(step.attr), line[pos + next]);
	TrimString(step.attr);
	StripQuotes(step.attr);
	g_hAutoPlans[class].PushArray(step);
	return true;
}

static int AutoUpgrade_ClassOf(const char[] name)
{
	for (int i = 1; i < sizeof(g_AutoClassNames); i++)
	{
		if (StrEqual(name, g_AutoClassNames[i], false))
		{
			return i;
		}
	}
	return 0;
}

/** The item slot of TF2's upgrade command (upgrade-menu.sp); player upgrades are -1. */
static bool AutoUpgrade_SlotOf(const char[] name, int &slot)
{
	static const char names[][] = { "primary", "secondary", "melee", "", "sapper", "pda", "watch" };
	if (StrEqual(name, "player", false))
	{
		slot = AUTO_SLOT_PLAYER;
		return true;
	}
	for (int i = 0; i < sizeof(names); i++)
	{
		if (names[i][0] != '\0' && StrEqual(name, names[i], false))
		{
			slot = i;
			return true;
		}
	}
	return false;
}

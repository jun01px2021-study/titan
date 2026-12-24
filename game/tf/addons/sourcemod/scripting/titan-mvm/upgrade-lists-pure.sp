// titan-mvm: each player their own upgrade list on Machine Attacks (titantf/titan#1675), the rules only.
// Used by upgrade-lists.sp, which has the explanation. No game state here, so tests/test-titan-mvm-upgrade-lists.sp
// includes this file on its own. Needs <sourcemod> and autoupgrade-lists.sp.
//
// The pool is every upgrade of every list of the map, each different one once. A list is the places of its
// upgrades in the pool: a player's own game counts places in the list, TF2's server counts them in the pool.

#define UPLIST_ATTR_LEN 64
#define UPLIST_ICON_LEN 128
#define UPLIST_VALUE_LEN 24
/** One bit per list in UpEntry.lists. */
#define UPLIST_MOST 31

/** What a list is for. 1 to 9 are the TFClassTypes. */
#define UPKIND_UNKNOWN -1
#define UPKIND_NORMAL 0
#define UPKIND_PREMIUM 10
#define UPKIND_SUPPORT 11
#define UPKIND_PACKAGE 12
#define UPKIND_MELEE 13
/** 21 to 29: what !upgrades adds for a class on the extended station (upgrade-extended.sp). */
#define UPKIND_MENU 20

#define UPSIGN_PREFIX "upgrade_button_"

/** An upgrade as its file has it. The values stay text, so the pool file says exactly the same. */
enum struct UpEntry
{
	char attr[UPLIST_ATTR_LEN];
	char icon[UPLIST_ICON_LEN];
	char increment[UPLIST_VALUE_LEN];
	char cap[UPLIST_VALUE_LEN];
	char cost[UPLIST_VALUE_LEN];
	char quality[UPLIST_VALUE_LEN];   // "" when the file has none
	char tier[UPLIST_VALUE_LEN];
	int group;
	int lists;   // the lists that have it, one bit each
}

enum struct UpList
{
	char path[PLATFORM_MAX_PATH];
	int kind;
	ArrayList places;   // place in this list -> place in the pool
}

/** What one player has now. */
enum struct UpPlayer
{
	int list;
	int next;     // the list that waits until the station's screen is closed, -1 for none
	bool open;    // the station's screen is open
	int class;    // 0 before the first spawn
}

int UpPure_KindOf(const char[] path)
{
	int list = AutoLists_Of(path);
	if (list != AUTO_LIST_SHARED)
	{
		return list == AUTO_LIST_UNKNOWN ? UPKIND_UNKNOWN : list;
	}
	if (StrContains(path, "mvm_pu", false) == -1)
	{
		return UPKIND_NORMAL;
	}
	if (StrContains(path, "mvm_pu_po", false) != -1)
	{
		return UPKIND_SUPPORT;
	}
	if (StrContains(path, "mvm_pu_pa", false) != -1)
	{
		return UPKIND_PACKAGE;
	}
	return StrContains(path, "mvm_pu_melee", false) != -1 ? UPKIND_MELEE : UPKIND_PREMIUM;
}

/** The list a sign is for, by the name the maps give its button. */
int UpPure_KindOfSign(const char[] name)
{
	// In the order of the kinds: NORMAL, the nine classes, PREMIUM, SUPPORT, PACKAGE.
	static const char ends[][] = { "n", "sc", "sn", "so", "de", "me", "he", "py", "sp", "en", "p", "po", "pa" };
	int start = strlen(UPSIGN_PREFIX);
	if (strncmp(name, UPSIGN_PREFIX, start, false) != 0)
	{
		return UPKIND_UNKNOWN;
	}
	for (int i = 0; i < sizeof(ends); i++)
	{
		if (StrEqual(name[start], ends[i], false))
		{
			return i;
		}
	}
	return UPKIND_UNKNOWN;
}

void UpPure_KindName(int kind, char[] out, int size)
{
	switch (kind)
	{
		case UPKIND_UNKNOWN: strcopy(out, size, "unknown");
		case UPKIND_NORMAL: strcopy(out, size, "NORMAL");
		case UPKIND_PREMIUM: strcopy(out, size, "PREMIUM");
		case UPKIND_SUPPORT: strcopy(out, size, "SUPPORT");
		case UPKIND_PACKAGE: strcopy(out, size, "PACKAGE");
		case UPKIND_MELEE: strcopy(out, size, "MELEE");
		default:
		{
			if (kind >= UPKIND_MENU)
			{
				strcopy(out, size, "EXTENDED");
				return;
			}
			strcopy(out, size, g_AutoClassNames[kind]);
			out[0] = CharToUpper(out[0]);
		}
	}
}

/** The path in a map output that sets the station's list ("target,SetCustomUpgradesFile,path,0,-1"). */
bool UpPure_PathIn(const char[] output, char[] path, int size)
{
	static const char input[] = "SetCustomUpgradesFile";
	char text[512];
	strcopy(text, sizeof(text), output);
	ReplaceString(text, sizeof(text), "\x1B", ","); // newer maps separate the parts with ESC
	int at = StrContains(text, input, false);
	if (at == -1 || text[at + strlen(input)] != ',')
	{
		return false;
	}
	strcopy(path, size, text[at + strlen(input) + 1]);
	int end = FindCharInString(path, ',');
	if (end != -1)
	{
		path[end] = '\0';
	}
	TrimString(path);
	return path[0] != '\0';
}

/** The number of the list with this path, -1 when there is none. */
int UpPure_ListAt(ArrayList lists, const char[] path)
{
	UpList list;
	for (int i = 0; i < lists.Length; i++)
	{
		lists.GetArray(i, list, sizeof(list));
		if (StrEqual(list.path, path, false))
		{
			return i;
		}
	}
	return -1;
}

int UpPure_ListOfKind(ArrayList lists, int kind)
{
	for (int i = 0; kind != UPKIND_UNKNOWN && i < lists.Length; i++)
	{
		if (lists.Get(i, UpList::kind) == kind)
		{
			return i;
		}
	}
	return -1;
}

/** Adds a list without its upgrades and returns its number, or the one it has. -1 when there are too many. */
int UpPure_AddList(ArrayList lists, const char[] path)
{
	int at = UpPure_ListAt(lists, path);
	return at != -1 ? at : UpPure_PushList(lists, path, UpPure_KindOf(path));
}

/** Adds a list in any case. -1 when there are too many. */
int UpPure_PushList(ArrayList lists, const char[] path, int kind)
{
	if (lists.Length >= UPLIST_MOST)
	{
		return -1;
	}
	UpList list;
	strcopy(list.path, sizeof(list.path), path);
	list.kind = kind;
	list.places = new ArrayList();
	return lists.PushArray(list, sizeof(list));
}

/** Adds the next upgrade of a list. The same upgrade in two lists is in the pool once. */
void UpPure_AddEntry(ArrayList pool, ArrayList lists, int list, UpEntry entry)
{
	int at = UpPure_Find(pool, entry);
	if (at == -1)
	{
		UpEntry other;
		other = entry;
		other.lists = 0;
		at = pool.PushArray(other, sizeof(other));
	}
	UpPure_PutIn(pool, lists, list, at);
}

/** The place of the same upgrade in the pool, -1 when there is none. */
int UpPure_Find(ArrayList pool, UpEntry entry)
{
	UpEntry other;
	for (int i = 0; i < pool.Length; i++)
	{
		pool.GetArray(i, other, sizeof(other));
		if (UpPure_Same(entry, other))
		{
			return i;
		}
	}
	return -1;
}

/** The next upgrade of a list is the one at this place of the pool. */
void UpPure_PutIn(ArrayList pool, ArrayList lists, int list, int at)
{
	pool.Set(at, pool.Get(at, UpEntry::lists) | (1 << list), UpEntry::lists);
	ArrayList places = lists.Get(list, UpList::places);
	places.Push(at);
}

static bool UpPure_Same(UpEntry a, UpEntry b)
{
	return a.group == b.group && StrEqual(a.attr, b.attr, false) && StrEqual(a.icon, b.icon, false)
		&& StrEqual(a.increment, b.increment) && StrEqual(a.cap, b.cap) && StrEqual(a.cost, b.cost)
		&& StrEqual(a.quality, b.quality) && StrEqual(a.tier, b.tier);
}

/** TF2 leaves an upgrade out that it does not know, here and in the player's own game: every later one moves up. */
void UpPure_Drop(ArrayList pool, ArrayList lists, int at)
{
	pool.Erase(at);
	for (int i = 0; i < lists.Length; i++)
	{
		ArrayList places = lists.Get(i, UpList::places);
		for (int k = places.Length - 1; k >= 0; k--)
		{
			int place = places.Get(k);
			if (place == at)
			{
				places.Erase(k);
			}
			else if (place > at)
			{
				places.Set(k, place - 1);
			}
		}
	}
}

void UpPure_Clear(ArrayList pool, ArrayList lists)
{
	for (int i = 0; i < lists.Length; i++)
	{
		ArrayList places = lists.Get(i, UpList::places);
		delete places;
	}
	lists.Clear();
	pool.Clear();
}

/** The place in the pool of a place in a list, -1 when the list has no such place. */
int UpPure_ToPool(ArrayList lists, int list, int place)
{
	if (list < 0 || list >= lists.Length)
	{
		return -1;
	}
	ArrayList places = lists.Get(list, UpList::places);
	return place < 0 || place >= places.Length ? -1 : places.Get(place);
}

static int UpPure_Bit(int list)
{
	return list < 0 ? 0 : 1 << list;
}

/** What auto-upgrade buys from: PREMIUM and the class's own list, and SUPPORT or PACKAGE when the player picked it. */
int UpPure_AutoView(ArrayList lists, int class, int start, int current)
{
	int main = UpPure_ListOfKind(lists, UPKIND_PREMIUM);
	int view = UpPure_Bit(main == -1 ? start : main) | UpPure_Bit(UpPure_ListOfKind(lists, class));
	int kind = current < 0 || current >= lists.Length ? UPKIND_UNKNOWN : lists.Get(current, UpList::kind);
	return kind >= UPKIND_SUPPORT ? view | UpPure_Bit(current) : view;
}

/** What !upgrades shows: the map's first list, PREMIUM, the class's own list and the one the player picked. */
int UpPure_MenuView(ArrayList lists, int class, int start, int current)
{
	return UpPure_AutoView(lists, class, start, current) | UpPure_Bit(start) | UpPure_Bit(current);
}

/** The list when a player joins and after a class change: the class's own, or the map's first list when it has none. */
int UpPure_AfterClass(ArrayList lists, int class, int start)
{
	int own = UpPure_ListOfKind(lists, class);
	return own == -1 ? start : own;
}

/** The player gets another list. False when it has to wait until the station's screen is closed. */
bool UpPure_Pick(UpPlayer player, int list)
{
	if (player.open)
	{
		player.next = list;
		return false;
	}
	player.list = list;
	player.next = -1;
	return true;
}

/** The station's screen is closed. True when a list waited and is the player's now. */
bool UpPure_Close(UpPlayer player)
{
	player.open = false;
	if (player.next == -1)
	{
		return false;
	}
	player.list = player.next;
	player.next = -1;
	return true;
}

// The strange display (titantf/titan#1754), the part without engine calls: ranks, names, which count
// to show, the text. tests/test-achievement-strange.sp covers it. The tables are strange_data.sp.

#include <titan/common/number>
#include "strange_data.sp"

#define STRANGE_KILLS 0  // the counter type that counts kills
#define STRANGE_PARTS 3  // strange parts a weapon can have
#define STRANGE_TEXT  219 // HUD text the game takes, with its end (TITAN_LIMIT_HUD)
// Seconds after the last kill until Steam's count wins over ours: it follows a few seconds later.
#define STRANGE_SETTLE 60.0

/** What the display knows of one weapon. */
enum struct StrangeItem
{
	int steam;     // the last count Steam gave
	int shown;     // that count, or ours while Steam's is still on its way
	int first;     // the count when the player first held it here: the start of this session
	float killAt;  // game time of the last kill we counted ourselves
	bool follows;  // Steam's count went up here, so it does reach this server
}

static int Strange_Find(const int[] ids, int count, int id)
{
	int low = 0, high = count - 1;
	while (low <= high)
	{
		int middle = (low + high) / 2;
		if (ids[middle] == id)
		{
			return middle;
		}
		if (ids[middle] < id)
		{
			low = middle + 1;
		}
		else
		{
			high = middle - 1;
		}
	}
	return -1;
}

/** The weapon's name; "Weapon" for one newer than the table. */
void Strange_WeaponName(int defIndex, char[] name, int maxlen)
{
	int row = Strange_Find(g_iStrangeWeaponIds, sizeof(g_iStrangeWeaponIds), defIndex);
	strcopy(name, maxlen, row == -1 ? "Weapon" : g_sStrangeWeaponNames[row]);
}

/** The counter a weapon starts with: kills for most, sentry kills for a wrench. */
int Strange_WeaponType(int defIndex)
{
	int row = Strange_Find(g_iStrangeWeaponIds, sizeof(g_iStrangeWeaponIds), defIndex);
	return row == -1 ? STRANGE_KILLS : g_iStrangeWeaponTypes[row];
}

/** What a counter counts, such as "Headshot Kills". False for one the table does not have. */
bool Strange_TypeName(int type, char[] name, int maxlen)
{
	int row = Strange_Find(g_iStrangeTypeIds, sizeof(g_iStrangeTypeIds), type);
	if (row == -1)
	{
		return false;
	}
	strcopy(name, maxlen, g_sStrangeTypeNames[row]);
	return true;
}

/**
 * The rank of a count: a row of g_sStrangeRankNames. The game's own rule: the first level whose end is
 * above the count, else the last one. `next` is the row of the next rank, -1 at the top.
 */
int Strange_RankOf(int type, int count, int &next)
{
	int row = Strange_Find(g_iStrangeTypeIds, sizeof(g_iStrangeTypeIds), type);
	int list = row == -1 ? 0 : g_iStrangeTypeLists[row];
	int last = g_iStrangeListStart[list + 1] - 1;
	int rank = g_iStrangeListStart[list];
	while (rank < last && count >= g_iStrangeRankEnds[rank])
	{
		rank++;
	}
	next = rank == last ? -1 : rank + 1;
	return rank;
}

void Strange_Start(StrangeItem item, int steam)
{
	item.steam = steam;
	item.shown = steam;
	item.first = steam;
	item.killAt = 0.0;
	item.follows = false;
}

/** A kill Steam counts too: shown at once. */
void Strange_Kill(StrangeItem item, float now)
{
	item.shown++;
	item.killAt = now;
}

/** Steam's count, read again. It wins when it is higher, or once it had time to catch up. */
void Strange_Read(StrangeItem item, int steam, float now)
{
	if (steam > item.steam)
	{
		item.follows = true;
	}
	item.steam = steam;
	if (steam >= item.shown || (item.follows && now - item.killAt > STRANGE_SETTLE))
	{
		item.shown = steam;
	}
}

/** Adds a part to the text, whole or not at all. An empty line stands between two parts. */
static bool Strange_Add(char[] text, int maxlen, const char[] between, const char[] part)
{
	if (strlen(text) + strlen(between) + strlen(part) >= maxlen)
	{
		return false;
	}
	StrCat(text, maxlen, between);
	StrCat(text, maxlen, part);
	return true;
}

/**
 * The display: rank and name, the count with this session's, the next rank, then the strange parts
 * that still fit. A part of a type the table does not have is left out.
 */
void Strange_Text(int defIndex, int type, StrangeItem item, const int[] partTypes, const int[] partCounts, int parts,
	char[] text, int maxlen)
{
	char name[64], line[160], number[16], left[16];
	int next;
	int rank = Strange_RankOf(type, item.shown, next);
	Strange_WeaponName(defIndex, name, sizeof(name));
	FormatEx(text, maxlen, "%s %s", g_sStrangeRankNames[rank], name);

	if (!Strange_TypeName(type, name, sizeof(name)))
	{
		strcopy(name, sizeof(name), "Kills");
	}
	Titan_FormatNumber(item.shown, number, sizeof(number));
	FormatEx(line, sizeof(line), "%s: %s", name, number);
	Strange_Add(text, maxlen, "\n\n", line);
	Titan_FormatNumber(item.shown - item.first, number, sizeof(number));
	FormatEx(line, sizeof(line), "This session: %s", number);
	Strange_Add(text, maxlen, "\n", line);

	if (next == -1)
	{
		Strange_Add(text, maxlen, "\n\n", "Highest rank");
	}
	else
	{
		Titan_FormatNumber(g_iStrangeRankEnds[rank], number, sizeof(number));
		Titan_FormatNumber(g_iStrangeRankEnds[rank] - item.shown, left, sizeof(left));
		FormatEx(line, sizeof(line), "Next: %s at %s\n%s left", g_sStrangeRankNames[next], number, left);
		Strange_Add(text, maxlen, "\n\n", line);
	}

	bool first = true;
	for (int i = 0; i < parts; i++)
	{
		if (!Strange_TypeName(partTypes[i], name, sizeof(name)))
		{
			continue;
		}
		Titan_FormatNumber(partCounts[i], number, sizeof(number));
		FormatEx(line, sizeof(line), "%s: %s", name, number);
		if (Strange_Add(text, maxlen, first ? "\n\n" : "\n", line))
		{
			first = false;
		}
	}
}

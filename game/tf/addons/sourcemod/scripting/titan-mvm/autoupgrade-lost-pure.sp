// titan-mvm: which bought upgrades a player lost the use of (titantf/titan#1595). Used by autoupgrade-lost.sp.
// Pure rules, so tests/test-titan-mvm-autoupgrade.sp includes this file on its own. Needs <sourcemod>.
//
// TF2 keeps every upgrade a player bought in one list: the class, the item number, the upgrade and the
// price paid. It puts one back only on the same class and the same item number, so after a class change
// or a weapon swap the rest does nothing. Those entries go out of the list and their price is cash again.
// - Another class: every body and weapon upgrade of a class the player neither is nor picked.
// - Another weapon: the upgrades of this class on an item that is not in the loadout and not carried.
// Canteen charges stay, as with TF2's own refund.

/** The item number TF2 has for a body upgrade. */
#define LOST_BODY 0xFFFF
/** Ints of one entry in TF2's list (CUpgradeInfo). */
#define LOST_INTS 4

/** One bought upgrade. */
enum struct LostEntry
{
	int class;
	int item;
	int upgrade;
	int cost;
	/** The two bytes of the entry TF2 does not use: autoupgrade-carry-pure.sp. */
	int mark;
}

/** What a sweep gave back. */
enum struct LostSum
{
	int cash;
	int count;
	/** The class and item of the first one. */
	int class;
	int item;
}

bool AutoLost_IsCanteen(int item)
{
	return item == 489 || item == 1163 || item == 30015 || item == 30535;
}

/** TF2's list is where we think it is: no entry has a value TF2 cannot have written. */
bool AutoLost_Sane(ArrayList bought)
{
	LostEntry entry;
	for (int i = 0; i < bought.Length; i++)
	{
		bought.GetArray(i, entry, sizeof(entry));
		if (entry.class < 1 || entry.class > 9 || entry.upgrade < 0 || entry.upgrade > 1023 || entry.cost < 0 || entry.cost > 1000000)
		{
			return false;
		}
	}
	return true;
}

/** `class` is what the player is, `picked` what they chose. `has`: the items in their loadout and hands. */
bool AutoLost_IsLost(LostEntry entry, int class, int picked, ArrayList has, bool weapons)
{
	if (AutoLost_IsCanteen(entry.item))
	{
		return false;
	}
	if (!weapons)
	{
		return entry.class != class && entry.class != picked;
	}
	return entry.class == class && entry.item != LOST_BODY && has.FindValue(entry.item) == -1;
}

/** Takes the lost upgrades out of `bought` and adds up what was paid for them. */
void AutoLost_Take(ArrayList bought, int class, int picked, ArrayList has, bool weapons, LostSum sum)
{
	LostEntry entry;
	sum.cash = 0;
	sum.count = 0;
	for (int i = 0; i < bought.Length; i++)
	{
		bought.GetArray(i, entry, sizeof(entry));
		if (!AutoLost_IsLost(entry, class, picked, has, weapons))
		{
			continue;
		}
		if (sum.count++ == 0)
		{
			sum.class = entry.class;
			sum.item = entry.item;
		}
		sum.cash += entry.cost;
		bought.Erase(i--);
	}
}

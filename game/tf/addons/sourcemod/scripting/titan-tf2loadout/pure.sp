// titan-tf2loadout: pure rules (#1726). What an item of the site's answer is,
// which weapon slot it takes, which hats go together. No game state here; tests
// in tests/test-titan-tf2loadout.sp.

#include <titan/loadout-off>

/** Weapon slots of a player this plugin fills: primary, secondary, melee, (3 unused), a Spy's watch. */
#define TF2L_SLOTS 5
/** Most hats on a player, as in TF2. */
#define TF2L_HATS 3
/** Halloween spells: item attributes 1004 to 1009. */
#define TF2L_SPELLS 6
#define TF2L_SPELL_FIRST 1004
#define TF2L_SPELL_LAST  1009

/** `slot` of an item in the site's answer. */
enum Tf2Slot
{
	Tf2Slot_None = 0,
	Tf2Slot_Primary,
	Tf2Slot_Secondary,
	Tf2Slot_Melee,
	Tf2Slot_Pda,
	Tf2Slot_Pda2,
	Tf2Slot_Building,
	Tf2Slot_Cosmetic,
	Tf2Slot_Taunt
};

/** One item of a player's loadout. 0 or false is "none", for `style` it is -1. */
enum struct Tf2Item
{
	int classType;
	Tf2Slot slot;
	int defindex;
	int skin;
	/** 1 Factory New to 5 Battle Scarred. */
	int wear;
	int unusual;
	bool australium;
	bool festive;
	int killstreak;
	int sheen;
	int killstreaker;
	int paint;
	/** The BLU colour of a paint with two. */
	int paint2;
	int style;
	int spellCount;
	int spellAttrs[TF2L_SPELLS];
	float spellValues[TF2L_SPELLS];
}

/** The loadout in use for one class. */
enum struct Tf2Loadout
{
	int classType;
	char slug[24];
	char name[64];
}

Tf2Slot Tf2L_SlotOf(const char[] name)
{
	static const char names[][] = {
		"", "primary", "secondary", "melee", "pda", "pda2", "building", "cosmetic", "taunt"
	};
	for (int i = 1; i < sizeof(names); i++)
	{
		if (StrEqual(name, names[i]))
		{
			return view_as<Tf2Slot>(i);
		}
	}
	return Tf2Slot_None;
}

/**
 * The weapon slot (GetPlayerWeaponSlot) of an item in TF2's loadout slot
 * `loadoutSlot` for this class; -1 for one the player keeps their own of: a
 * Spy's Sapper and Disguise Kit, an Engineer's PDAs and toolbox.
 */
int Tf2L_WeaponSlot(int classType, int loadoutSlot)
{
	if (classType == 8)
	{
		switch (loadoutSlot)
		{
			case 0, 1: return 0; // the revolver is "secondary" in the loadout and the first weapon in the game
			case 2: return 2;
			case 6: return 4;    // the watch
		}
		return -1;
	}
	return loadoutSlot >= 0 && loadoutSlot <= 2 ? loadoutSlot : -1;
}

/** Neither a hat nor a taunt. */
bool Tf2L_IsWeapon(Tf2Slot slot)
{
	return slot != Tf2Slot_Cosmetic && slot != Tf2Slot_Taunt;
}

/** The bit of primary, secondary or melee (titan/own-weapon); 0 for any other slot, a Spy's watch too. */
int Tf2L_SlotBit(int slot)
{
	return slot >= 0 && slot <= 2 ? 1 << slot : 0;
}

/** The loadout fills this weapon slot: the player does not want their own weapon there (`ownSlots`, #1851). */
bool Tf2L_FillsSlot(int slot, int ownSlots)
{
	return slot != -1 && (Tf2L_SlotBit(slot) & ownSlots) == 0;
}

/** A hat or other cosmetic (TF2's loadout slots head, misc and misc2). */
bool Tf2L_IsHatSlot(int loadoutSlot)
{
	return loadoutSlot == 7 || loadoutSlot == 8 || loadoutSlot == 10;
}

/** The value of the wear attribute (TF2 has five: 0.2 is Factory New, 1.0 Battle Scarred). */
float Tf2L_Wear(int wear)
{
	if (wear < 1)
	{
		return 0.2;
	}
	return wear >= 5 ? 1.0 : 0.2 * float(wear);
}

/** The style to set, -1 for none: an Australium weapon is gold in its style 1. */
int Tf2L_Style(int style, bool australium)
{
	return style == -1 && australium ? 1 : style;
}

/** Quality of the made item: Unusual or Unique. */
int Tf2L_Quality(int unusual)
{
	return unusual > 0 ? 5 : 6;
}

/** Two hats share a place on the body: one's region is in a group the other rules out. */
bool Tf2L_Clash(int maskA, int groupA, int maskB, int groupB)
{
	return (maskA & groupB) != 0 || (groupA & maskB) != 0;
}

/**
 * Which of the player's own hats stay next to the loadout's: those that clash
 * with none of these, up to three hats in all. Returns one bit per own hat.
 */
int Tf2L_KeepHats(const int[] ours, const int[] oursGroup, int ourCount, const int[] own, const int[] ownGroup, int ownCount)
{
	int keep = 0;
	int total = ourCount;
	for (int i = 0; i < ownCount && total < TF2L_HATS; i++)
	{
		bool clash = false;
		for (int j = 0; j < ourCount && !clash; j++)
		{
			clash = Tf2L_Clash(ours[j], oursGroup[j], own[i], ownGroup[i]);
		}
		if (!clash)
		{
			keep |= 1 << i;
			total++;
		}
	}
	return keep;
}

/** An item from the player's TF2 backpack has a number there: not a stock item, and not one a plugin made. */
bool Tf2L_IsRealItem(int idLow, int idHigh)
{
	return !(idLow == 0 && idHigh == 0) && !(idLow == -1 && idHigh == -1);
}

/** What lies on the ground came from this plugin: a Unique or Unusual weapon of an account, but of no backpack. */
bool Tf2L_IsOurDrop(int quality, int account, int idLow, int idHigh)
{
	return account != 0 && (quality == 5 || quality == 6) && !Tf2L_IsRealItem(idLow, idHigh);
}

/**
 * The item is given while loadout weapons are off for this reason. Hats and the taunt are looks: always. Melee only:
 * the melee weapon and the watch too.
 */
bool Tf2L_GivesIn(Tf2Slot slot, PvpOff off)
{
	if (off == PvpOff_Medieval || off == PvpOff_Melee)
	{
		return slot != Tf2Slot_Primary && slot != Tf2Slot_Secondary;
	}
	return off == PvpOff_None || slot == Tf2Slot_Cosmetic || slot == Tf2Slot_Taunt;
}

/** The unusual effect of a taunt has one particle system per team: the one for `team` (3 is BLU). */
void Tf2L_TeamEffect(char[] effect, int maxlen, int team)
{
	ReplaceString(effect, maxlen, team == 3 ? "teamcolor_red" : "teamcolor_blue", team == 3 ? "teamcolor_blue" : "teamcolor_red");
}

/** The item as one number, to tell a changed loadout from any other loadout edit. */
int Tf2L_Sign(const Tf2Item item)
{
	int sum = item.classType * 9 + view_as<int>(item.slot);
	sum = sum * 31 + item.defindex;
	sum = sum * 31 + item.skin;
	sum = sum * 31 + item.wear;
	sum = sum * 31 + item.unusual;
	sum = sum * 31 + (item.australium ? 2 : 0) + (item.festive ? 1 : 0);
	sum = sum * 31 + item.killstreak;
	sum = sum * 31 + item.sheen;
	sum = sum * 31 + item.killstreaker;
	sum = sum * 31 + item.paint;
	sum = sum * 31 + item.paint2;
	sum = sum * 31 + item.style;
	for (int i = 0; i < item.spellCount; i++)
	{
		sum = sum * 31 + item.spellAttrs[i] * 8 + RoundToNearest(item.spellValues[i]);
	}
	return sum;
}

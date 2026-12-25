// titan-robotweapons: the pure rules of "Use my own TF2 weapon" (#1851, own.sp).
// A player's choice is one number: a bit for each class and weapon slot in which
// they want their own TF2 weapon. No game state here; tests in
// tests/robotweapons-own.sp.

#define OWN_CLASSES 9
/** Every bit a choice can have. */
#define OWN_ALL ((1 << (OWN_CLASSES * TITAN_FOUND_SLOTS)) - 1)

/** What stands in a weapon slot after a spawn or resupply; a Legend's weapon goes over all of them. */
enum OwnFill
{
	OwnFill_Own = 0,
	/** A robot weapon taken from the ground on this map (hold.sp). */
	OwnFill_Held,
	/** Picked on titan.tf (loadout.sp). */
	OwnFill_Pick,
	/** The TF2 loadout from titan.tf (titan-tf2loadout). */
	OwnFill_Tf2
};

/** The bit of a class (1 to 9) and slot, 0 when there is no such slot. */
int Own_Bit(int classType, int slot)
{
	return classType >= 1 && classType <= OWN_CLASSES && TitanFound_IsSlot(slot)
		? 1 << ((classType - 1) * TITAN_FOUND_SLOTS + slot) : 0;
}

/** `choice` with the player's own weapon switched on or off for a class and slot; the other slots stay. */
int Own_With(int choice, int classType, int slot, bool own)
{
	int bit = Own_Bit(classType, slot);
	return own ? choice | bit : choice & ~bit;
}

/** The slots (TitanFound_SlotBit) of a class in which the player wants their own weapon. */
int Own_SlotsOf(int choice, int classType)
{
	int slots = 0;
	for (int slot = 0; slot < TITAN_FOUND_SLOTS; slot++)
	{
		if ((choice & Own_Bit(classType, slot)) != 0)
		{
			slots |= TitanFound_SlotBit(slot);
		}
	}
	return slots;
}

/**
 * The choice of a player whose account just came (setting `ownWeapons`, #668).
 * `here` is what this server has, `moved`: that went to the account before. Then
 * the account is right. The first time both count, so no slot chosen on a server
 * before is lost.
 */
int Own_Merge(int here, int account, bool moved)
{
	return (moved ? account : here | account) & OWN_ALL;
}

/** The choice as the cookie keeps it: "<number> a" when the account has it, "<number>" when not yet. */
void Own_ToCookie(int choice, bool moved, char[] value, int maxlen)
{
	FormatEx(value, maxlen, moved ? "%d a" : "%d", choice & OWN_ALL);
}

/** The choice in this cookie is on the account. */
bool Own_IsMoved(const char[] value)
{
	return StrContains(value, " a") != -1;
}

/**
 * Who fills a slot. `own`: the player wants their own weapon there, so neither
 * the site's pick nor the TF2 loadout counts. A robot weapon they took from the
 * ground after that does: they chose it last.
 */
OwnFill Own_FillOf(bool own, bool held, bool picked, bool tf2)
{
	if (held)
	{
		return OwnFill_Held;
	}
	if (own)
	{
		return OwnFill_Own;
	}
	if (picked)
	{
		return OwnFill_Pick;
	}
	return tf2 ? OwnFill_Tf2 : OwnFill_Own;
}

/**
 * The player took a weapon off on the site: it was picked in this preset and is
 * not any more. Another preset is no such choice: what they picked up stays.
 */
bool Own_IsTakenOff(bool samePreset, bool before, bool now)
{
	return samePreset && before && !now;
}

/** The player picked a weapon on the site just now: for its slot that ends "use my own". */
bool Own_IsNewPick(bool samePreset, bool before, bool now)
{
	return samePreset && !before && now;
}

/** TF2's own loadout has another weapon in the slot than the last time the player was this class. */
bool Own_IsChanged(int classBefore, int itemBefore, int classNow, int itemNow)
{
	return classBefore == classNow && itemBefore != itemNow;
}

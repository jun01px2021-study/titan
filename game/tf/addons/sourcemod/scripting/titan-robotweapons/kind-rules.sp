// titan-robotweapons: pure rules of the weapons charged robots drop (#1830).
// Overclocked, Australium and Cursed robots (titan/robot-kind) drop theirs more
// often than a normal one, and better: the chances and shares here are the
// defaults of the convars in kinds.sp. Also which weapon on the ground makes room
// for a new one. No game state here; tests in tests/robotweapons-kinds.sp.

#include <titan/gold-items>
#include <titan/robot-kind>

/** Chance (0-1) that the robot drops its weapon, and that a giant of its kind does. */
#define ROBOTKIND_OVERCLOCKED_CHANCE "0.08"
#define ROBOTKIND_OVERCLOCKED_GIANT  "0.35"
#define ROBOTKIND_AUSTRALIUM_CHANCE  "0.25"
#define ROBOTKIND_AUSTRALIUM_GIANT   "0.6"
#define ROBOTKIND_CURSED_CHANCE      "1"
#define ROBOTKIND_CURSED_GIANT       "1"
/** Shares of the tiers, as titan_robotweapons_tier_* for normal robots. */
#define ROBOTKIND_OVERCLOCKED_BASE   "45"
#define ROBOTKIND_OVERCLOCKED_MYTHIC "35"
#define ROBOTKIND_OVERCLOCKED_EXOTIC "20"
#define ROBOTKIND_AUSTRALIUM_BASE    "0"
#define ROBOTKIND_AUSTRALIUM_MYTHIC  "65"
#define ROBOTKIND_AUSTRALIUM_EXOTIC  "35"
#define ROBOTKIND_CURSED_BASE        "0"
#define ROBOTKIND_CURSED_MYTHIC      "40"
#define ROBOTKIND_CURSED_EXOTIC      "60"

/** Who dropped the weapon, with its kind: "Australium Soldier", "Cursed Giant Heavy". A normal robot has its name alone. */
void RobotKind_Owner(int kind, const char[] robot, char[] owner, int maxlen)
{
	if (kind <= TITAN_KIND_NONE || kind >= TITAN_KINDS || StrContains(robot, TITAN_KIND_NAMES[kind], false) == 0)
	{
		strcopy(owner, maxlen, robot);
		return;
	}
	Format(owner, maxlen, "%s %s", TITAN_KIND_NAMES[kind], robot);
}

/** The best kinds: chat names them in their own colour. */
bool RobotKind_IsSpecial(int kind)
{
	return kind == TITAN_KIND_AUSTRALIUM || kind == TITAN_KIND_CURSED;
}

/**
 * The weapon a robot drops is gold: an Australium robot's, when both its item and
 * its model have TF2's own gold. It gets the item number that shows it (its own or
 * its twin's: same class, model and stats). True when it is gold now.
 */
bool RobotKind_Gild(int kind, RobotWeaponItem item)
{
	int gold = kind == TITAN_KIND_AUSTRALIUM && Titan_GoldSkin(item.model) != 0 ? Titan_GoldItem(item.defindex) : 0;
	if (gold == 0 || TitanFound_IsGold(item.attrs, item.values, item.attrCount))
	{
		return gold != 0;
	}
	item.defindex = gold;
	item.attrCount = TitanFound_AddGold(item.attrs, item.values, item.attrCount, TITAN_FOUND_ATTRS_MAX);
	return true;
}

/** The first weapon goes before the second one when a new drop needs a place: the lower rarity, then the lower score, then the one that vanishes sooner. */
bool RobotDrop_GoesFirst(TitanWeaponRarity rarity, float score, float expires, TitanWeaponRarity otherRarity, float otherScore, float otherExpires)
{
	if (rarity != otherRarity)
	{
		return view_as<int>(rarity) < view_as<int>(otherRarity);
	}
	return score != otherScore ? score < otherScore : expires < otherExpires;
}

/** A robot's new weapon may take the place of the weakest one on the ground: never when that one is rarer. */
bool RobotDrop_MayReplace(TitanWeaponRarity fresh, TitanWeaponRarity weakest)
{
	return view_as<int>(fresh) >= view_as<int>(weakest);
}

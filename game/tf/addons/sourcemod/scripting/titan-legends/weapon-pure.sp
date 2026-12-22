// titan-legends: pure helpers of the signature weapon a legend drops when it
// dies (#863): which weapons qualify, the legend's boosted stats the weapon
// carries, who may pick it up and the class word of the chat line. No game
// state here; tests in tests/test-titan-legends-weapon.sp.

/** Most item attributes one signature weapon carries. */
#define LEGEND_WEAPON_STATS_MAX    8
/** A drop nobody takes vanishes after this many seconds. */
#define LEGEND_WEAPON_LIFETIME     60.0
/** A player this close (units, feet to the weapon) picks it up. */
#define LEGEND_WEAPON_PICKUP_RANGE 80.0

/** One signature weapon: on the ground or in a player's hands. */
enum struct LegendWeaponItem
{
	/** 0 = no weapon here. */
	int defindex;
	int classType;
	int power;
	/** Size it had on the legend (1.0 normal, #1422). */
	float scale;
	/** The legend's name and colour in chat, and the weapon's model on the ground. */
	char title[128];
	char color[8];
	char model[PLATFORM_MAX_PATH];
}

/**
 * The weapon goes from one place (the ground, a player's hands) to another as
 * it is. `from` is empty after, so there is only ever one of it. False when
 * there is none, or `to` already has one.
 */
bool LegendWeapon_Move(LegendWeaponItem from, LegendWeaponItem to)
{
	if (from.defindex <= 0 || to.defindex > 0)
	{
		return false;
	}
	to = from;
	from.defindex = 0;
	return true;
}

/**
 * A weapon a player holds and uses: a tf_weapon_* entity (or the all-class
 * saxxy), not a wearable (shields, boots, backpacks), builder, sapper, PDA or
 * invisibility watch. `classname` is already translated for the class.
 */
bool LegendWeapon_IsHoldable(const char[] classname)
{
	if (StrEqual(classname, "saxxy"))
	{
		return true;
	}
	if (StrContains(classname, "tf_weapon_") != 0)
	{
		return false;
	}
	if (StrEqual(classname, "tf_weapon_builder") || StrEqual(classname, "tf_weapon_sapper")
		|| StrEqual(classname, "tf_weapon_invis") || StrContains(classname, "tf_weapon_pda") == 0)
	{
		return false;
	}
	return true;
}

/**
 * The legend's boosted stats as item attributes (defindex, value) for its
 * signature weapon. Every weapon: +50% damage, 20% faster fire, +50% clip,
 * 30% faster reload, a team-shine killstreak sheen. `doubleFire`: the legend
 * fired twice as fast (the arrowVolley power, powers.sp), so its weapon does
 * too. A medigun also heals and builds charge 50% faster.
 * Returns how many were written (at most `maxlen`).
 */
int LegendWeapon_Stats(bool doubleFire, bool medigun, int[] attrs, float[] values, int maxlen)
{
	int count = 0;
	count = LegendWeapon_Put(attrs, values, maxlen, count, 2, 1.5);    // damage bonus
	count = LegendWeapon_Put(attrs, values, maxlen, count, 6, doubleFire ? 0.5 : 0.8); // fire rate bonus
	count = LegendWeapon_Put(attrs, values, maxlen, count, 4, 1.5);    // clip size bonus
	count = LegendWeapon_Put(attrs, values, maxlen, count, 97, 0.7);   // reload time decreased
	if (medigun)
	{
		count = LegendWeapon_Put(attrs, values, maxlen, count, 8, 1.5);  // heal rate bonus
		count = LegendWeapon_Put(attrs, values, maxlen, count, 10, 1.5); // ubercharge rate bonus
	}
	count = LegendWeapon_Put(attrs, values, maxlen, count, 2025, 2.0); // killstreak tier: specialized
	count = LegendWeapon_Put(attrs, values, maxlen, count, 2014, 1.0); // killstreak sheen: team shine
	return count;
}

static int LegendWeapon_Put(int[] attrs, float[] values, int maxlen, int count, int attr, float value)
{
	if (count >= maxlen)
	{
		return count;
	}
	attrs[count] = attr;
	values[count] = value;
	return count + 1;
}

/**
 * Whether a player may pick up the weapon: alive, a human, of the weapon's
 * class (either team), not already holding a legend weapon, within range.
 */
bool LegendWeapon_CanPick(int playerClass, int weaponClass, bool alive, bool bot, bool holding, float distance)
{
	return alive && !bot && !holding && weaponClass >= 1 && weaponClass <= 9
		&& playerClass == weaponClass && distance <= LEGEND_WEAPON_PICKUP_RANGE;
}

/** The class in a word for chat ("Soldier"), "" for none. TFClassType order. */
void LegendWeapon_ClassName(int classType, char[] name, int maxlen)
{
	static const char names[10][] = {
		"", "Scout", "Sniper", "Soldier", "Demoman", "Medic", "Heavy", "Pyro", "Spy", "Engineer"
	};
	strcopy(name, maxlen, classType >= 1 && classType <= 9 ? names[classType] : "");
}

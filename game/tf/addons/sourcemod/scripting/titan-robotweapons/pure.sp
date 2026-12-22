// titan-robotweapons: pure rules of the weapons robots drop (#894). Which
// robots drop, how often, which weapons and attributes carry over, how much
// use a weapon takes before it breaks and its TF2 wear name. No game state
// here; tests in tests/test-titan-robotweapons.sp.

#include <titan/giant>

/** Where a dropped weapon came from. Legends drop their own (titan-legends, #863). */
enum RobotWeaponSource
{
	RobotWeaponSource_None = 0,
	RobotWeaponSource_Robot,
	RobotWeaponSource_Giant
};

/** Most item attributes one dropped weapon carries. */
#define ROBOTWEAPON_ATTRS_MAX     16
/** A player this close (units, feet to the weapon) picks it up. */
#define ROBOTWEAPON_PICKUP_RANGE  80.0
/** Durability (uses) of a fresh weapon, by source. */
#define ROBOTWEAPON_DURABILITY_ROBOT 400
#define ROBOTWEAPON_DURABILITY_GIANT 900
/** Chat warnings when durability falls to these percentages. */
#define ROBOTWEAPON_WARN_LOW      25
#define ROBOTWEAPON_WARN_CRITICAL 10

/** One robot weapon: what it is, its stats and the durability left. */
enum struct RobotWeaponItem
{
	int defindex;
	/** Weapon slot (GetPlayerWeaponSlot) it takes, the same for the robot and the player. */
	int slot;
	int classType;
	RobotWeaponSource source;
	/** Size it had on the robot (1.0 normal, #1422). */
	float scale;
	int attrCount;
	int attrs[ROBOTWEAPON_ATTRS_MAX];
	float values[ROBOTWEAPON_ATTRS_MAX];
	int durability;
	/** 0 = no weapon here. */
	int maxDurability;
	char classname[64];
	char title[96];
	/** Its model on the ground. */
	char model[PLATFORM_MAX_PATH];
}

/**
 * The weapon goes from one place (the ground, a player's hands) to another,
 * with its stats and the durability left. `from` is empty after, so there is
 * only ever one of it. False when there is none, or `to` already has one.
 */
bool RobotWeapon_Move(RobotWeaponItem from, RobotWeaponItem to)
{
	if (from.maxDurability <= 0 || to.maxDurability > 0)
	{
		return false;
	}
	to = from;
	from.maxDurability = 0;
	return true;
}

/**
 * The robot's source, or None when it drops nothing: humans, Sentry Busters
 * and legend robots (titan-legends names them "Legend <numeral> · <name>" and
 * drops their signature weapon itself).
 */
RobotWeaponSource RobotWeapon_SourceOf(bool bot, bool giant, bool buster, const char[] name)
{
	if (!bot || buster || RobotWeapon_IsLegendName(name))
	{
		return RobotWeaponSource_None;
	}
	return giant ? RobotWeaponSource_Giant : RobotWeaponSource_Robot;
}

/** A titan-legends robot ("Legend IV · The Larper"), by the name it gives the bot. */
bool RobotWeapon_IsLegendName(const char[] name)
{
	return StrContains(name, "Legend ") == 0 && StrContains(name, "·") != -1;
}

/** The drop chance (0-1) of a source; `robot` and `giant` are the convar values. */
float RobotWeapon_Chance(RobotWeaponSource source, float robot, float giant)
{
	switch (source)
	{
		case RobotWeaponSource_Robot: return RobotWeapon_Clamp01(robot);
		case RobotWeaponSource_Giant: return RobotWeapon_Clamp01(giant);
	}
	return 0.0;
}

static float RobotWeapon_Clamp01(float value)
{
	return value < 0.0 ? 0.0 : (value > 1.0 ? 1.0 : value);
}

/** The size a dropped weapon keeps (#1422): a giant's own (`robotScale`), a regular robot's is normal. */
float RobotWeapon_ScaleOf(RobotWeaponSource source, float robotScale)
{
	return source == RobotWeaponSource_Giant ? Titan_GiantWeaponScale(robotScale) : 1.0;
}

/** Durability of a fresh weapon from `source`: giant weapons last longer. */
int RobotWeapon_MaxDurability(RobotWeaponSource source)
{
	return source == RobotWeaponSource_Giant ? ROBOTWEAPON_DURABILITY_GIANT : ROBOTWEAPON_DURABILITY_ROBOT;
}

/** Durability left as a whole percentage (0-100); a weapon with any left shows at least 1. */
int RobotWeapon_Percent(int left, int max)
{
	if (max <= 0 || left <= 0)
	{
		return 0;
	}
	if (left >= max)
	{
		return 100;
	}
	int percent = left * 100 / max;
	return percent < 1 ? 1 : percent;
}

/** TF2's wear name for the durability left (Factory New down to Battle Scarred). */
void RobotWeapon_WearName(int percent, char[] name, int maxlen)
{
	if (percent > 80)
	{
		strcopy(name, maxlen, "Factory New");
	}
	else if (percent > 60)
	{
		strcopy(name, maxlen, "Minimal Wear");
	}
	else if (percent > 40)
	{
		strcopy(name, maxlen, "Field-Tested");
	}
	else if (percent > 20)
	{
		strcopy(name, maxlen, "Well-Worn");
	}
	else
	{
		strcopy(name, maxlen, "Battle Scarred");
	}
}

/** The warning threshold crossed going from `before` to `after` percent: 25, 10 or 0 for none. */
int RobotWeapon_WarningCrossed(int before, int after)
{
	if (before > ROBOTWEAPON_WARN_CRITICAL && after <= ROBOTWEAPON_WARN_CRITICAL && after > 0)
	{
		return ROBOTWEAPON_WARN_CRITICAL;
	}
	if (before > ROBOTWEAPON_WARN_LOW && after <= ROBOTWEAPON_WARN_LOW && after > ROBOTWEAPON_WARN_CRITICAL)
	{
		return ROBOTWEAPON_WARN_LOW;
	}
	return 0;
}

/**
 * A weapon a player holds and uses: a tf_weapon_* entity (or the all-class
 * saxxy), not a wearable, builder, sapper, PDA or invisibility watch.
 */
bool RobotWeapon_IsHoldable(const char[] classname)
{
	if (StrEqual(classname, "saxxy"))
	{
		return true;
	}
	if (StrContains(classname, "tf_weapon_") != 0)
	{
		return false;
	}
	return !StrEqual(classname, "tf_weapon_builder") && !StrEqual(classname, "tf_weapon_sapper")
		&& !StrEqual(classname, "tf_weapon_invis") && StrContains(classname, "tf_weapon_pda") != 0;
}

/**
 * Whether a player may pick up the weapon: alive, a human defender (RED), of
 * the robot's class, not already holding a robot weapon, within range.
 */
bool RobotWeapon_CanPick(int playerClass, int weaponClass, int team, bool alive, bool bot, bool holding, float distance)
{
	return alive && !bot && !holding && team == 2 && weaponClass >= 1 && weaponClass <= 9
		&& playerClass == weaponClass && distance <= ROBOTWEAPON_PICKUP_RANGE;
}

/**
 * One attribute a dropped weapon keeps, and how far: the robot's own value
 * when it helps the player, else the source's base boost, capped. Returns
 * the value to set, or 0.0 to leave the attribute off. `robotValue` is 0.0
 * when the robot's weapon does not have it.
 */
float RobotWeapon_AttrValue(int attr, float robotValue, RobotWeaponSource source)
{
	bool giant = source == RobotWeaponSource_Giant;
	switch (attr)
	{
		// Bigger is better (multipliers): base boost, cap.
		case 2: return RobotWeapon_Better(robotValue, giant ? 1.3 : 1.15, 2.0);   // damage bonus
		case 4: return RobotWeapon_Better(robotValue, giant ? 1.25 : 0.0, 3.0);   // clip size bonus
		case 8: return RobotWeapon_Better(robotValue, giant ? 1.25 : 0.0, 2.0);   // heal rate bonus
		case 10: return RobotWeapon_Better(robotValue, giant ? 1.25 : 0.0, 2.0);  // ubercharge rate bonus
		case 37: return RobotWeapon_Better(robotValue, giant ? 1.5 : 0.0, 2.0);   // hidden primary max ammo bonus
		case 45: return RobotWeapon_Better(robotValue, 0.0, 2.0);                 // bullets per shot bonus
		case 99: return RobotWeapon_Better(robotValue, 0.0, 1.5);                 // blast radius increased
		case 103: return RobotWeapon_Better(robotValue, 0.0, 2.0);                // projectile speed increased
		// Smaller is better (multipliers): base boost, floor.
		case 6: return RobotWeapon_Lower(robotValue, giant ? 0.9 : 0.0, 0.5);     // fire rate bonus
		case 97: return RobotWeapon_Lower(robotValue, giant ? 0.85 : 0.0, 0.5);   // reload time decreased
		case 178: return RobotWeapon_Lower(robotValue, 0.0, 0.5);                 // deploy time decreased
		// Flags and small additive bonuses.
		case 266: return robotValue > 0.0 ? 1.0 : 0.0;                           // projectile penetration
		case 16: return RobotWeapon_Better(robotValue, 0.0, 25.0);               // heal on hit
	}
	return 0.0;
}

/** The attributes RobotWeapon_AttrValue knows, in the order they are set. */
int RobotWeapon_KnownAttrs(int[] attrs, int maxlen)
{
	static const int known[] = { 2, 4, 6, 8, 10, 16, 37, 45, 97, 99, 103, 178, 266 };
	int count = 0;
	for (int i = 0; i < sizeof(known) && count < maxlen; i++)
	{
		attrs[count++] = known[i];
	}
	return count;
}

/** Bigger-is-better multiplier: the larger of the robot's (if above 1) and the base, at most `cap`; 0 for none. */
static float RobotWeapon_Better(float robot, float base, float cap)
{
	float value = robot > 1.0 && robot > base ? robot : base;
	if (value <= 0.0)
	{
		return 0.0;
	}
	return value > cap ? cap : value;
}

/** Smaller-is-better multiplier: the smaller of the robot's (if below 1) and the base, at least `floor`; 0 for none. */
static float RobotWeapon_Lower(float robot, float base, float floor)
{
	float value = base;
	if (robot > 0.0 && robot < 1.0 && (value <= 0.0 || robot < value))
	{
		value = robot;
	}
	if (value <= 0.0)
	{
		return 0.0;
	}
	return value < floor ? floor : value;
}

/** Killstreak sheen of the drop: Deadly Daffodil for robots, Hot Rod for giants. */
int RobotWeapon_Sheen(RobotWeaponSource source)
{
	return source == RobotWeaponSource_Giant ? 7 : 2;
}

/** The weapon in words from its entity class ("tf_weapon_rocketlauncher" -> "Rocket Launcher"). */
void RobotWeapon_KindName(const char[] classname, char[] name, int maxlen)
{
	static const char keys[][] = {
		"tf_weapon_rocketlauncher_directhit", "tf_weapon_rocketlauncher_airstrike", "tf_weapon_rocketlauncher_fireball",
		"tf_weapon_rocketlauncher", "tf_weapon_particle_cannon", "tf_weapon_grenadelauncher", "tf_weapon_cannon",
		"tf_weapon_pipebomblauncher", "tf_weapon_minigun", "tf_weapon_flamethrower", "tf_weapon_flaregun",
		"tf_weapon_scattergun", "tf_weapon_soda_popper", "tf_weapon_pep_brawler_blaster", "tf_weapon_handgun_scout",
		"tf_weapon_sniperrifle", "tf_weapon_compound_bow", "tf_weapon_crossbow", "tf_weapon_syringegun_medic",
		"tf_weapon_medigun", "tf_weapon_revolver", "tf_weapon_knife", "tf_weapon_sentry_revenge",
		"tf_weapon_shotgun", "tf_weapon_smg", "tf_weapon_pistol", "tf_weapon_bat", "tf_weapon_sword",
		"tf_weapon_fists", "tf_weapon_wrench", "tf_weapon_bonesaw", "tf_weapon_fireaxe", "tf_weapon_shovel",
		"tf_weapon_bottle", "tf_weapon_club", "tf_weapon_jar", "tf_weapon_raygun", "tf_weapon_drg_pomson"
	};
	static const char names[][] = {
		"Direct Hit", "Air Strike", "Dragon's Fury",
		"Rocket Launcher", "Cow Mangler", "Grenade Launcher", "Loose Cannon",
		"Stickybomb Launcher", "Minigun", "Flamethrower", "Flare Gun",
		"Scattergun", "Soda Popper", "Baby Face's Blaster", "Shortstop",
		"Sniper Rifle", "Huntsman", "Crusader's Crossbow", "Syringe Gun",
		"Medi Gun", "Revolver", "Knife", "Frontier Justice",
		"Shotgun", "SMG", "Pistol", "Bat", "Sword",
		"Fists", "Wrench", "Bonesaw", "Fire Axe", "Shovel",
		"Bottle", "Kukri", "Jar", "Righteous Bison", "Pomson"
	};
	for (int i = 0; i < sizeof(keys); i++)
	{
		if (StrContains(classname, keys[i]) == 0)
		{
			strcopy(name, maxlen, names[i]);
			return;
		}
	}
	strcopy(name, maxlen, "Weapon");
}

/** "Giant Heavy's Minigun": the robot's name (cut to 40 bytes) and the weapon. */
void RobotWeapon_Title(const char[] robot, const char[] kind, char[] title, int maxlen)
{
	char owner[41];
	strcopy(owner, sizeof(owner), robot);
	TrimString(owner);
	if (owner[0] == '\0')
	{
		strcopy(owner, sizeof(owner), "Robot");
	}
	int len = strlen(owner);
	Format(title, maxlen, "%s'%s %s", owner, owner[len - 1] == 's' ? "" : "s", kind);
}

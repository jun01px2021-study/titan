// titan-robotweapons: pure rules of the Titan loadout weapons outside MvM
// (#1648): where they stay off, and how strong a robot's stats may be against
// players. No game state here (pvp.sp); tests in tests/robotweapons-pvp.sp.

/** Why the loadout weapons are off here. */
enum PvpOff
{
	PvpOff_None = 0,
	/** The mode gives its own weapons, or the player's are part of its rules. */
	PvpOff_Mode,
	/** A ranked or mixed match (TF2's tournament mode). */
	PvpOff_Match,
	PvpOff_Medieval,
	/** Sudden Death with melee weapons only. */
	PvpOff_Melee
};

/** The modes (titan-modes ids) with their own weapons, or rules a stronger weapon breaks. */
static const char s_sPvpOffModes[][] =
{
	"battle-royale", "boss-fight", "deathrun", "dodgeball", "fortress-royale", "freakfortress", "glass-attack",
	"gungame", "huntsman-hell", "jailbreak", "jump", "kart-racing", "mge", "minigames", "official-vsh", "prop-hunt",
	"randomizer", "roleplay", "scp-fortress", "slender-fortress", "slide", "smash-fortress", "stop-that-tank",
	"super-zombie-fortress", "tf2ware", "tfgo", "the-hidden", "the-hunted", "warioware"
};

bool Pvp_IsOffMode(const char[] mode)
{
	for (int i = 0; i < sizeof(s_sPvpOffModes); i++)
	{
		if (StrEqual(mode, s_sPvpOffModes[i]))
		{
			return true;
		}
	}
	return false;
}

/** Whether loadout weapons are off. MvM runs in TF2's tournament mode too: that is no match. */
PvpOff Pvp_OffFor(bool mvm, const char[] mode, bool tournament, bool medieval, bool meleeOnly)
{
	if (Pvp_IsOffMode(mode))
	{
		return PvpOff_Mode;
	}
	if (mvm)
	{
		return PvpOff_None;
	}
	if (tournament)
	{
		return PvpOff_Match;
	}
	return medieval ? PvpOff_Medieval : (meleeOnly ? PvpOff_Melee : PvpOff_None);
}

/** The reason in chat. */
void Pvp_Reason(PvpOff off, char[] text, int maxlen)
{
	switch (off)
	{
		case PvpOff_Mode: strcopy(text, maxlen, "this game mode has its own weapons or rules");
		case PvpOff_Match: strcopy(text, maxlen, "this is a ranked or mixed match");
		case PvpOff_Medieval: strcopy(text, maxlen, "this map is in Medieval mode");
		case PvpOff_Melee: strcopy(text, maxlen, "Sudden Death is melee only");
		default: text[0] = '\0';
	}
}

/* ------------------------------ the PvP limits ----------------------------- */

/* The stats a weapon keeps against players. From PVPSTAT_ADDED on they add up, before that they multiply. */
enum
{
	PVPSTAT_NONE = -1,
	PVPSTAT_LOOK,
	PVPSTAT_DAMAGE,
	PVPSTAT_LESS_DAMAGE,
	PVPSTAT_BUILDINGS,
	PVPSTAT_SHOT_TIME,
	PVPSTAT_RELOAD_TIME,
	PVPSTAT_CLIP,
	PVPSTAT_AMMO,
	PVPSTAT_AMMO_SECONDARY,
	PVPSTAT_PROJECTILE_SPEED,
	PVPSTAT_BLAST_RADIUS,
	PVPSTAT_SPREAD,
	PVPSTAT_SWITCH_TIME,
	PVPSTAT_MOVE_SPEED,
	PVPSTAT_AIM_SPEED,
	PVPSTAT_SPIN_TIME,
	PVPSTAT_SNIPER_CHARGE,
	PVPSTAT_BURN_DAMAGE,
	PVPSTAT_BURN_TIME,
	PVPSTAT_HEAL_RATE,
	PVPSTAT_UBER_RATE,
	PVPSTAT_RECHARGE_TIME,
	PVPSTAT_MELEE_RANGE,
	PVPSTAT_TAKEN,
	PVPSTAT_TAKEN_FIRE,
	PVPSTAT_TAKEN_BLAST,
	PVPSTAT_TAKEN_BULLETS,
	PVPSTAT_KNOCKBACK,
	PVPSTAT_ADDED,
	PVPSTAT_HEAL_ON_HIT = PVPSTAT_ADDED,
	PVPSTAT_HEAL_ON_KILL,
	PVPSTAT_REGEN,
	PVPSTAT_BLEEDING,
	PVPSTAT_AIM_ERROR,
	PVPSTAT_COUNT
};

/**
 * THE LIST: the least and the most each stat may be against players, all
 * attributes of that stat together (1.0 is the stock weapon). Damage 1.1: a
 * rocket (112) or the Force-A-Nature (113) at point blank leaves a player with
 * 125 health alive, as the stock one does.
 */
static const float s_fPvpLimits[PVPSTAT_COUNT][2] =
{
	{ 0.0, 0.0 },       // look: as it is
	{ 0.0, 1.1 },       // damage, pellets per shot (Pvp_MaxDamage: some weapons differ)
	{ 0.0, 1.0 },       // less damage
	{ 0.0, 1.5 },       // damage to buildings
	{ 0.8, 1000.0 },    // time between shots
	{ 0.6, 1000.0 },    // reload time
	{ 0.0, 1.5 },       // clip size
	{ 0.0, 2.0 },       // carried ammo, primary
	{ 0.0, 2.0 },       // carried ammo, secondary
	{ 0.1, 1.4 },       // projectile speed
	{ 0.1, 1.15 },      // blast radius
	{ 0.6, 10.0 },      // spread
	{ 0.5, 10.0 },      // time to switch
	{ 0.1, 1.1 },       // move speed
	{ 0.1, 1.25 },      // move speed while aiming
	{ 0.75, 10.0 },     // minigun spin-up time
	{ 0.0, 1.25 },      // sniper charge
	{ 0.0, 1.25 },      // afterburn damage
	{ 0.0, 1.5 },       // afterburn time
	{ 0.0, 1.25 },      // healing
	{ 0.0, 1.25 },      // ÜberCharge rate
	{ 0.75, 100.0 },    // throwables' recharge time
	{ 0.1, 1.25 },      // melee reach
	{ 0.8, 100.0 },     // damage taken
	{ 0.8, 100.0 },     // fire damage taken
	{ 0.8, 100.0 },     // blast damage taken
	{ 0.8, 100.0 },     // bullet damage taken
	{ 0.5, 100.0 },     // knockback taken
	{ -100.0, 10.0 },   // health on hit
	{ -100.0, 50.0 },   // health on kill
	{ -100.0, 3.0 },    // health per second
	{ 0.0, 5.0 },       // seconds of bleeding
	{ 0.0, 90.0 }       // aim error in degrees
};

/** Which stat an attribute is. One that is not here stays off the weapon against players (crits, other projectiles, stuns ...). */
int Pvp_StatOf(int attr)
{
	switch (attr)
	{
		case 134, 142, 150, 261, 350, 436, 2013, 2014, 2025: return PVPSTAT_LOOK;
		case 2, 45: return PVPSTAT_DAMAGE;
		case 1, 138: return PVPSTAT_LESS_DAMAGE;
		case 137, 775: return PVPSTAT_BUILDINGS;
		case 5, 6, 394, 396: return PVPSTAT_SHOT_TIME;
		case 96, 97, 241, 318: return PVPSTAT_RELOAD_TIME;
		case 3, 4, 335, 424: return PVPSTAT_CLIP;
		case 37, 76, 77: return PVPSTAT_AMMO;
		case 25, 78, 79: return PVPSTAT_AMMO_SECONDARY;
		case 103, 104: return PVPSTAT_PROJECTILE_SPEED;
		case 99, 100: return PVPSTAT_BLAST_RADIUS;
		case 36, 106: return PVPSTAT_SPREAD;
		case 177, 178, 199, 547, 772, 773: return PVPSTAT_SWITCH_TIME;
		case 54, 107: return PVPSTAT_MOVE_SPEED;
		case 75, 183: return PVPSTAT_AIM_SPEED;
		case 86, 87: return PVPSTAT_SPIN_TIME;
		case 41, 90, 91: return PVPSTAT_SNIPER_CHARGE;
		case 71, 72: return PVPSTAT_BURN_DAMAGE;
		case 73, 74: return PVPSTAT_BURN_TIME;
		case 7, 8: return PVPSTAT_HEAL_RATE;
		case 9, 10: return PVPSTAT_UBER_RATE;
		case 278: return PVPSTAT_RECHARGE_TIME;
		case 263, 264: return PVPSTAT_MELEE_RANGE;
		case 205, 206, 412: return PVPSTAT_TAKEN;
		case 60, 61: return PVPSTAT_TAKEN_FIRE;
		case 64, 65: return PVPSTAT_TAKEN_BLAST;
		case 66, 67: return PVPSTAT_TAKEN_BULLETS;
		case 252, 329, 405: return PVPSTAT_KNOCKBACK;
		case 16, 110: return PVPSTAT_HEAL_ON_HIT;
		case 180: return PVPSTAT_HEAL_ON_KILL;
		case 57: return PVPSTAT_REGEN;
		case 149: return PVPSTAT_BLEEDING;
		case 411: return PVPSTAT_AIM_ERROR;
	}
	return PVPSTAT_NONE;
}

/**
 * The most damage of one kind of weapon (1.0 is stock). A hit of a Huntsman
 * (120), a sticky (138) or a sniper rifle (150) is just under a class's health,
 * so none of them gets more. The others here may have what the strongest stock
 * weapon of their kind has (the Direct Hit, the Brass Beast).
 */
float Pvp_MaxDamage(const char[] classname)
{
	if (StrEqual(classname, "tf_weapon_compound_bow") || StrEqual(classname, "tf_weapon_pipebomblauncher")
		|| StrContains(classname, "tf_weapon_sniperrifle") == 0)
	{
		return 1.0;
	}
	if (StrEqual(classname, "tf_weapon_rocketlauncher_directhit"))
	{
		return 1.25;
	}
	if (StrEqual(classname, "tf_weapon_minigun") || StrEqual(classname, "tf_weapon_sword")
		|| StrEqual(classname, "tf_weapon_revolver"))
	{
		return 1.2;
	}
	return StrEqual(classname, "tf_weapon_fists") ? 1.3 : s_fPvpLimits[PVPSTAT_DAMAGE][1];
}

/**
 * A weapon's stats as they are against players: each within the list, those not
 * in it gone. Changes `attrs` and `values` (a copy: the player's weapon keeps
 * its own) and returns how many are left.
 */
int Pvp_Limit(const char[] classname, int[] attrs, float[] values, int count)
{
	float total[PVPSTAT_COUNT];
	for (int stat = 0; stat < PVPSTAT_COUNT; stat++)
	{
		total[stat] = stat >= PVPSTAT_ADDED ? 0.0 : 1.0;
	}
	int kept = 0;
	for (int i = 0; i < count; i++)
	{
		int stat = Pvp_StatOf(attrs[i]);
		if (stat == PVPSTAT_NONE)
		{
			continue;
		}
		float value = values[i];
		if (stat != PVPSTAT_LOOK)
		{
			float least = s_fPvpLimits[stat][0];
			float most = stat == PVPSTAT_DAMAGE ? Pvp_MaxDamage(classname) : s_fPvpLimits[stat][1];
			if (stat >= PVPSTAT_ADDED)
			{
				value = Pvp_Between(value, least - total[stat], most - total[stat]);
				total[stat] += value;
			}
			else
			{
				// Nothing left of it (no damage at all): the rest changes nothing.
				float rest = total[stat] > 0.0 ? total[stat] : 1.0;
				value = Pvp_Between(value, least / rest, most / rest);
				total[stat] *= value;
			}
		}
		attrs[kept] = attrs[i];
		values[kept++] = value;
	}
	return kept;
}

static float Pvp_Between(float value, float least, float most)
{
	return value < least ? least : (value > most ? most : value);
}

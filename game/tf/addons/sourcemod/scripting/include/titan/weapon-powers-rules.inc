// What a Mythic or Exotic weapon gives its holder of the robot that dropped it
// (titantf/titan#1657): the one list of the robot's player attributes that go
// over, each with its limits, and how one adds up with the same stat of the
// weapon itself. No game state here (that is titan/weapon-powers); tests in
// tests/test-titan-weapon-powers.sp. The site reads this list for "While held".
#if defined _titan_weapon_powers_rules_included
 #endinput
#endif
#define _titan_weapon_powers_rules_included

#include <titan/found-weapon-rules>

/** How a power counts. TIMES: 1.0 is normal. ADD: 0 is normal. ON: the holder has it or not. */
#define TITAN_POWER_TIMES 0.0
#define TITAN_POWER_ADD   1.0
#define TITAN_POWER_ON    2.0

/** TF2's "provide on active": what is on the weapon counts only while it is in the hands. */
#define TITAN_POWER_IN_HAND 128
/** Most attributes a weapon has with its powers. TF2 tells players about 20; the rest is for MvM upgrades. */
#define TITAN_POWERS_ON_WEAPON 18

/**
 * Row `i` of the list, the most important first: attribute, how it counts, its
 * lowest and highest value. False after the last one.
 *
 * Left out, so a robot's weapon never makes its holder worse off or breaks the game:
 * - a giant's slow walk (54, and 107 below 1.0): a robot walks its path, a player has to run
 * - no pickups and no healing (400 flag, 236, 69, 70, 109, 740): players live from them
 * - orders for the AI and the mission (478, 330, 498, 819, 820): they mean nothing on a player
 * - looks and sounds (134, 370, 542, 2014, 2025, 2027 and others)
 * - health and body size (26, 125, 140, 444, 620, 699): these come with an Exotic weapon in their own way
 */
stock bool TitanPowers_Row(int i, int &attr, float &how, float &low, float &high)
{
	static const float rows[][] = {
		// damage and fire rate
		{ 2.0, TITAN_POWER_TIMES, 0.5, 2.0 }, { 1.0, TITAN_POWER_TIMES, 0.5, 1.0 },
		{ 6.0, TITAN_POWER_TIMES, 0.6, 2.0 }, { 5.0, TITAN_POWER_TIMES, 1.0, 2.0 },
		// speed and jump
		{ 107.0, TITAN_POWER_TIMES, 1.0, 1.3 }, { 326.0, TITAN_POWER_TIMES, 1.0, 2.0 }, { 610.0, TITAN_POWER_TIMES, 1.0, 3.0 },
		{ 275.0, TITAN_POWER_ON, 0.0, 1.0 },
		// resistances: together never less than a quarter of the damage, and what makes a robot weaker goes along
		{ 60.0, TITAN_POWER_TIMES, 0.5, 1.0 }, { 62.0, TITAN_POWER_TIMES, 0.5, 1.0 }, { 64.0, TITAN_POWER_TIMES, 0.5, 1.0 },
		{ 66.0, TITAN_POWER_TIMES, 0.5, 1.0 }, { 205.0, TITAN_POWER_TIMES, 0.75, 1.5 }, { 206.0, TITAN_POWER_TIMES, 0.75, 1.5 },
		{ 412.0, TITAN_POWER_TIMES, 0.75, 1.5 }, { 61.0, TITAN_POWER_TIMES, 1.0, 1.5 }, { 63.0, TITAN_POWER_TIMES, 1.0, 1.5 },
		{ 65.0, TITAN_POWER_TIMES, 1.0, 1.5 }, { 67.0, TITAN_POWER_TIMES, 1.0, 1.5 }, { 402.0, TITAN_POWER_ON, 0.0, 1.0 },
		// health: a slow regeneration, never enough to stand in fire
		{ 57.0, TITAN_POWER_ADD, 0.0, 10.0 }, { 129.0, TITAN_POWER_ADD, -3.0, 0.0 }, { 180.0, TITAN_POWER_ADD, 0.0, 100.0 },
		{ 16.0, TITAN_POWER_ADD, 0.0, 20.0 }, { 220.0, TITAN_POWER_ADD, 0.0, 50.0 },
		// pushed around less
		{ 252.0, TITAN_POWER_TIMES, 0.4, 1.0 }, { 329.0, TITAN_POWER_TIMES, 0.3, 1.0 }, { 405.0, TITAN_POWER_TIMES, 0.3, 1.0 },
		// on a hit or a kill
		{ 31.0, TITAN_POWER_ADD, 0.0, 5.0 }, { 149.0, TITAN_POWER_ADD, 0.0, 5.0 }, { 208.0, TITAN_POWER_ON, 0.0, 1.0 },
		{ 218.0, TITAN_POWER_ON, 0.0, 1.0 }, { 32.0, TITAN_POWER_ADD, 0.0, 0.5 }, { 182.0, TITAN_POWER_ADD, 0.0, 3.0 },
		{ 181.0, TITAN_POWER_ON, 0.0, 2.0 },
		// reload, clip, ammo and shots
		{ 318.0, TITAN_POWER_TIMES, 0.4, 1.6 }, { 4.0, TITAN_POWER_TIMES, 1.0, 3.0 }, { 3.0, TITAN_POWER_TIMES, 0.5, 1.0 },
		{ 440.0, TITAN_POWER_ADD, 0.0, 8.0 }, { 112.0, TITAN_POWER_ADD, 0.0, 0.25 }, { 45.0, TITAN_POWER_TIMES, 1.0, 2.0 },
		{ 323.0, TITAN_POWER_ADD, 0.0, 2.0 }, { 488.0, TITAN_POWER_ADD, 0.0, 4.0 }, { 411.0, TITAN_POWER_ADD, 0.0, 3.0 },
		{ 99.0, TITAN_POWER_TIMES, 1.0, 1.5 }, { 100.0, TITAN_POWER_TIMES, 0.5, 1.0 }, { 103.0, TITAN_POWER_TIMES, 0.5, 2.0 },
		{ 71.0, TITAN_POWER_TIMES, 1.0, 2.0 }, { 73.0, TITAN_POWER_TIMES, 1.0, 2.0 }, { 264.0, TITAN_POWER_TIMES, 1.0, 2.0 },
		// healing, banners, captures, switching
		{ 8.0, TITAN_POWER_TIMES, 1.0, 2.0 }, { 10.0, TITAN_POWER_TIMES, 1.0, 2.0 }, { 314.0, TITAN_POWER_ADD, 0.0, 4.0 },
		{ 319.0, TITAN_POWER_TIMES, 1.0, 2.0 }, { 278.0, TITAN_POWER_TIMES, 0.4, 1.0 }, { 249.0, TITAN_POWER_TIMES, 1.0, 3.0 },
		{ 202.0, TITAN_POWER_TIMES, 1.0, 2.0 }, { 137.0, TITAN_POWER_TIMES, 1.0, 2.0 }, { 68.0, TITAN_POWER_ADD, 0.0, 2.0 },
		{ 178.0, TITAN_POWER_TIMES, 0.4, 1.0 }, { 177.0, TITAN_POWER_TIMES, 1.0, 1.5 }
	};
	if (i < 0 || i >= sizeof(rows))
	{
		return false;
	}
	attr = RoundToNearest(rows[i][0]);
	how = rows[i][1];
	low = rows[i][2];
	high = rows[i][3];
	return true;
}

/** `value` between `low` and `high`. */
static stock float TitanPowers_Clamp(float value, float low, float high)
{
	if (value > high)
	{
		return high;
	}
	return value > low ? value : low;
}

/** The value of a stat that changes nothing. */
stock float TitanPowers_Normal(float how)
{
	return how == TITAN_POWER_TIMES ? 1.0 : 0.0;
}

/**
 * The robot's attributes its weapon's holder gets, most important first, each
 * within its limits; one that would change nothing is not among them. Returns
 * how many.
 */
stock int TitanPowers_Of(const TitanWeaponRobot robot, int[] attrs, float[] powers, int maxlen)
{
	int count = 0;
	int attr;
	float how, low, high;
	for (int row = 0; count < maxlen && TitanPowers_Row(row, attr, how, low, high); row++)
	{
		for (int i = 0; i < robot.attrCount; i++)
		{
			if (robot.attrs[i] != attr)
			{
				continue;
			}
			float power = TitanPowers_Clamp(robot.values[i], low, high);
			if (power != TitanPowers_Normal(how))
			{
				attrs[count] = attr;
				powers[count++] = power;
			}
			break;
		}
	}
	return count;
}

/**
 * The stat `attr` of a weapon that has it at `own` already, with this power on
 * top. The two together stay within the power's limits; a weapon that is over
 * them by itself keeps what it has.
 */
stock float TitanPowers_Join(int attr, float own, float power)
{
	int id;
	float how, low, high;
	for (int row = 0; TitanPowers_Row(row, id, how, low, high); row++)
	{
		if (id != attr)
		{
			continue;
		}
		if (how == TITAN_POWER_ON)
		{
			return own > 0.0 ? own : power;
		}
		return TitanPowers_Clamp(how == TITAN_POWER_TIMES ? own * power : own + power, own < low ? own : low, own > high ? own : high);
	}
	return own;
}

// The robot's body an Exotic weapon gives its holder (titantf/titan#1657): how
// much health, how big and which model, and how the player's health goes over
// and back. No game state here (that is titan/weapon-body); tests in
// tests/test-titan-weapon-body.sp. The site reads the limits for "While held".
#if defined _titan_weapon_body_rules_included
 #endinput
#endif
#define _titan_weapon_body_rules_included

/** Most health of a holder in MvM: a real giant has 5000, a boss far more, and a player can heal. */
#define TITAN_BODY_HEALTH_MAX 10000
/** Against players: at most this part of the player's own health, what a medic's overheal gives too. */
#define TITAN_BODY_HEALTH_PVP 1.5
/** The size of a holder: the smallest, the biggest in MvM (doors and ceilings) and against players (an easy target, and still through every door). */
#define TITAN_BODY_SCALE_MIN  0.75
#define TITAN_BODY_SCALE_MAX  2.0
#define TITAN_BODY_SCALE_PVP  1.25
/** From this size on a robot looks like a giant (TITAN_GIANT_MIN_SCALE). */
#define TITAN_BODY_GIANT      1.5

/** The holder's max health with a weapon of a robot that had `robot` health; never below their `own`. `limited`: players fight players here. */
stock int TitanBody_Health(int robot, int own, bool limited)
{
	int most = limited ? RoundToFloor(float(own) * TITAN_BODY_HEALTH_PVP) : TITAN_BODY_HEALTH_MAX;
	int health = robot > most ? most : robot;
	return health > own ? health : own;
}

/** The health of a player at `health` of `own` when their max becomes `max`: the same part of it, so a switch heals nobody. */
stock int TitanBody_HealthOn(int health, int own, int max)
{
	if (own <= 0 || max <= own || health <= 0)
	{
		return health;
	}
	if (health >= own)
	{
		return health > max ? health : max; // full; an overheal is not made bigger
	}
	int now = health * max / own;
	return now > 0 ? now : 1;
}

/** The way back: from `health` of `max` to the same part of `own`. A living player stays alive. */
stock int TitanBody_HealthOff(int health, int own, int max)
{
	if (own <= 0 || max <= own || health <= 0)
	{
		return health;
	}
	if (health >= max)
	{
		return own;
	}
	int now = (health * own + max - 1) / max; // rounded up: on and off again gives what it was
	return now > 0 ? now : 1;
}

/** The holder's size with a weapon of a robot of size `robot` (0 = not known); 1.0 is a player's own. */
stock float TitanBody_Scale(float robot, bool limited)
{
	if (robot <= 0.0)
	{
		return 1.0;
	}
	float most = limited ? TITAN_BODY_SCALE_PVP : TITAN_BODY_SCALE_MAX;
	if (robot > most)
	{
		return most;
	}
	return robot < TITAN_BODY_SCALE_MIN ? TITAN_BODY_SCALE_MIN : robot;
}

/** TF2's own robot model of TFClassType `cls`, the giant one for a giant where TF2 has it. False for no class. */
stock bool TitanBody_Model(int cls, bool giant, char[] model, int maxlen)
{
	static const char names[][] = { "", "scout", "sniper", "soldier", "demo", "medic", "heavy", "pyro", "spy", "engineer" };
	model[0] = '\0';
	if (cls <= 0 || cls >= sizeof(names))
	{
		return false;
	}
	bool boss = giant && (cls == 1 || cls == 3 || cls == 4 || cls == 6 || cls == 7);
	FormatEx(model, maxlen, "models/bots/%s%s/bot_%s%s.mdl", names[cls], boss ? "_boss" : "", names[cls], boss ? "_boss" : "");
	return true;
}

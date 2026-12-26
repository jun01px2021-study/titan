// The gold robot models (titantf/titan#1711): copies of TF2's own robot models in the Golden skin's
// material, made by scripts/game/golden-models.py. An Australium robot of titan-mvm wears one
// (charge-gold.sp). A giant wears the same one: its skeleton is the normal robot's and its size is
// m_flModelScale. A robot without one here keeps its tint.
//
// On a Halloween mission the robots are zombies (#1846): TF2 leaves them the plain player model in
// its zombie skin and puts the class's Voodoo-Cursed Soul on them, the bones and rags of a zombie.
// Their gold body is the statue model of the class (Golden and Ice skin), which titan-cosmetics
// (skin_statue.sp) offers to every player anyway: all its skins but 8 are gold, the zombie ones (4 to 7,
// a Spy's 22 to 25) and a body's on the ground (0 and 1) too.
//
// Code that asks which robot a model is, or keeps the model for later, turns it back first
// (Titan_StockRobotOf, Titan_StockZombieOf). Rules only; tests in tests/test-titan-gold-robot.sp.
#if defined _titan_gold_robot_included
 #endinput
#endif
#define _titan_gold_robot_included

#define TITAN_GOLD_ROBOT_DIR "models/titan/goldbots2/"
#define TITAN_GOLD_ROBOTS 6
#define TITAN_GOLD_ZOMBIE_DIR "models/titan/statue/"
#define TITAN_GOLD_ZOMBIE_MATERIAL "materials/models/titan/gold2/gold2.vmt"
/** The nine Voodoo-Cursed Souls, "Zombie Scout" and on. */
#define TITAN_SOUL_FIRST 5617
#define TITAN_SOUL_LAST 5625

/** The robot's name in TF2's own files. The same list as ROBOTS in scripts/game/golden-models.py. */
stock void Titan_GoldRobotName(int index, char[] name, int maxlen)
{
	static const char names[TITAN_GOLD_ROBOTS][] = { "scout", "soldier", "pyro", "demo", "heavy", "sniper" };
	strcopy(name, maxlen, names[index]);
}

/** Our gold model of robot `index`. */
stock void Titan_GoldRobotModel(int index, char[] model, int maxlen)
{
	char name[16];
	Titan_GoldRobotName(index, name, sizeof(name));
	FormatEx(model, maxlen, "%sbot_%s.mdl", TITAN_GOLD_ROBOT_DIR, name);
}

/** Which gold robot stands in for TF2's robot model `model`, normal or giant; -1 for none. */
stock int Titan_GoldRobotFor(const char[] model)
{
	char name[16], path[PLATFORM_MAX_PATH];
	for (int index = 0; index < TITAN_GOLD_ROBOTS; index++)
	{
		Titan_GoldRobotName(index, name, sizeof(name));
		FormatEx(path, sizeof(path), "models/bots/%s/bot_%s.mdl", name, name);
		if (StrEqual(model, path, false))
		{
			return index;
		}
		FormatEx(path, sizeof(path), "models/bots/%s_boss/bot_%s_boss.mdl", name, name);
		if (StrEqual(model, path, false))
		{
			return index;
		}
	}
	return -1;
}

/**
 * Turns one of our gold models back into TF2's model of that robot (the giant one for a giant,
 * where TF2 has it). False, and nothing changes, for any other model.
 */
stock bool Titan_StockRobotOf(char[] model, int maxlen, bool giant)
{
	if (StrContains(model, TITAN_GOLD_ROBOT_DIR, false) != 0)
	{
		return false;
	}
	char name[16], path[PLATFORM_MAX_PATH];
	for (int index = 0; index < TITAN_GOLD_ROBOTS; index++)
	{
		Titan_GoldRobotModel(index, path, sizeof(path));
		if (!StrEqual(model, path, false))
		{
			continue;
		}
		Titan_GoldRobotName(index, name, sizeof(name));
		bool boss = giant && !StrEqual(name, "sniper");
		FormatEx(model, maxlen, boss ? "models/bots/%s_boss/bot_%s_boss.mdl" : "models/bots/%s/bot_%s.mdl", name, name);
		return true;
	}
	return false;
}

/** TF2's file name of a class (TFClassType) in models/player; false for no class. */
static stock bool Titan_ZombieName(int class, char[] name, int maxlen)
{
	static const char names[][] = { "", "scout", "sniper", "soldier", "demo", "medic", "heavy", "pyro", "spy", "engineer" };
	if (class < 1 || class >= sizeof(names))
	{
		return false;
	}
	strcopy(name, maxlen, names[class]);
	return true;
}

/** The gold body of a zombie robot of `class` (TFClassType), normal or giant; false for no class. */
stock bool Titan_GoldZombieModel(int class, char[] model, int maxlen)
{
	char name[16];
	if (!Titan_ZombieName(class, name, sizeof(name)))
	{
		return false;
	}
	FormatEx(model, maxlen, "%s%s.mdl", TITAN_GOLD_ZOMBIE_DIR, name);
	return true;
}

/** Turns the gold body of a zombie robot back into TF2's player model. False, and nothing changes, for any other model. */
stock bool Titan_StockZombieOf(char[] model, int maxlen)
{
	char name[16], path[PLATFORM_MAX_PATH];
	for (int class = 1; Titan_GoldZombieModel(class, path, sizeof(path)); class++)
	{
		if (StrEqual(model, path, false))
		{
			Titan_ZombieName(class, name, sizeof(name));
			FormatEx(model, maxlen, "models/player/%s.mdl", name);
			return true;
		}
	}
	return false;
}

/** `model`, a robot's custom model, leaves it TF2's plain player model: none, or that very model. */
stock bool Titan_IsPlayerModel(const char[] model)
{
	return model[0] == '\0' || StrContains(model, "models/player/", false) == 0;
}

/** The item is a Voodoo-Cursed Soul, the zombie parts of a class. */
stock bool Titan_IsSoul(int item)
{
	return item >= TITAN_SOUL_FIRST && item <= TITAN_SOUL_LAST;
}

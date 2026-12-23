// The gold robot models (titantf/titan#1711): copies of TF2's own robot models in the Golden skin's
// material, made by scripts/game/golden-models.py. An Australium robot of titan-mvm wears one
// (charge-gold.sp). A giant wears the same one: its skeleton is the normal robot's and its size is
// m_flModelScale. A robot without one here keeps its tint.
//
// Code that asks which robot a model is, or keeps the model for later, turns it back first
// (Titan_StockRobotOf). Rules only; tests in tests/test-titan-gold-robot.sp.
#if defined _titan_gold_robot_included
 #endinput
#endif
#define _titan_gold_robot_included

#define TITAN_GOLD_ROBOT_DIR "models/titan/goldbots/"
#define TITAN_GOLD_ROBOTS 6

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

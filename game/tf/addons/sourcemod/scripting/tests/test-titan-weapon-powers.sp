// Tests of what a Mythic or Exotic weapon gives of its robot
// (titan/weapon-powers-rules, #1657): which attributes go over, their limits,
// and how they add up with the stats of the weapon.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include <titan/weapon-powers-rules>

public Plugin myinfo =
{
	name = "Titan tests: weapon powers",
	author = "Titan",
	description = "SourceMod tests of titan/weapon-powers-rules",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-weapon-powers");
	Tests_Run("the list", Test_List);
	Tests_Run("what goes over", Test_Of);
	Tests_Run("what stays behind", Test_LeftOut);
	Tests_Run("limits", Test_Limits);
	Tests_Run("with the weapon's own stats", Test_Join);
	Tests_Run("never unkillable", Test_Resist);
	Tests_End();
}

static bool Near(float value, float want)
{
	return FloatAbs(value - want) < 0.001;
}

static void Give(TitanWeaponRobot robot, int attr, float value)
{
	robot.attrs[robot.attrCount] = attr;
	robot.values[robot.attrCount++] = value;
}

/** The power the robot's `attr` gives, -100.0 for none. */
static float PowerOf(const TitanWeaponRobot robot, int attr)
{
	int attrs[TITAN_FOUND_LISTED];
	float powers[TITAN_FOUND_LISTED];
	int count = TitanPowers_Of(robot, attrs, powers, sizeof(attrs));
	for (int i = 0; i < count; i++)
	{
		if (attrs[i] == attr)
		{
			return powers[i];
		}
	}
	return -100.0;
}

void Test_List()
{
	int attr, other;
	float how, low, high, a, b, c;
	int rows = 0;
	for (; TitanPowers_Row(rows, attr, how, low, high); rows++)
	{
		char name[32];
		Format(name, sizeof(name), "attribute %d", attr);
		AssertTrue(name, low < high && attr > 0);
		float normal = TitanPowers_Normal(how);
		AssertTrue(name, normal >= low && normal <= high); // a stat can always change nothing
		for (int i = 0; i < rows; i++)
		{
			TitanPowers_Row(i, other, a, b, c);
			AssertTrue(name, other != attr); // once in the list
		}
	}
	AssertTrue("it is there", rows > 40);
	AssertFalse("before the first", TitanPowers_Row(-1, attr, how, low, high));
}

void Test_Of()
{
	TitanWeaponRobot robot;
	int attrs[TITAN_FOUND_LISTED];
	float powers[TITAN_FOUND_LISTED];
	AssertEq("a robot without attributes", TitanPowers_Of(robot, attrs, powers, sizeof(attrs)), 0);
	Give(robot, 57, 5.0);
	Give(robot, 107, 1.2);
	Give(robot, 2, 1.5);
	AssertEq("all three", TitanPowers_Of(robot, attrs, powers, sizeof(attrs)), 3);
	AssertEq("damage comes first", attrs[0], 2);
	AssertTrue("as strong as the robot", Near(powers[0], 1.5));
	AssertEq("then speed", attrs[1], 107);
	AssertEq("then health", attrs[2], 57);
	AssertEq("no more than fits", TitanPowers_Of(robot, attrs, powers, 2), 2);
}

void Test_LeftOut()
{
	TitanWeaponRobot robot;
	int attrs[TITAN_FOUND_LISTED];
	float powers[TITAN_FOUND_LISTED];
	Give(robot, 107, 0.5);   // a giant's slow walk
	Give(robot, 54, 0.5);
	Give(robot, 400, 1.0);   // no flag
	Give(robot, 109, 0.1);   // no health packs
	Give(robot, 69, 0.0);    // no healing
	Give(robot, 26, 3000.0); // health is Exotic's
	Give(robot, 478, 1.0);   // the AI's
	Give(robot, 2, 1.0);     // changes nothing
	Give(robot, 57, 0.0);
	AssertEq("nothing of it", TitanPowers_Of(robot, attrs, powers, sizeof(attrs)), 0);
}

void Test_Limits()
{
	TitanWeaponRobot robot;
	Give(robot, 2, 10.0);
	Give(robot, 6, 0.01);
	Give(robot, 107, 3.0);
	Give(robot, 57, 500.0);
	Give(robot, 180, 5000.0);
	Give(robot, 252, 0.1);
	Give(robot, 208, 7.0);
	Give(robot, 275, 1.0);
	AssertTrue("damage", Near(PowerOf(robot, 2), 2.0));
	AssertTrue("fire rate", Near(PowerOf(robot, 6), 0.6));
	AssertTrue("speed", Near(PowerOf(robot, 107), 1.3));
	AssertTrue("regeneration", Near(PowerOf(robot, 57), 10.0));
	AssertTrue("health on a kill", Near(PowerOf(robot, 180), 100.0));
	AssertTrue("push", Near(PowerOf(robot, 252), 0.4));
	AssertTrue("on or off", Near(PowerOf(robot, 208), 1.0));
	AssertTrue("no fall damage", Near(PowerOf(robot, 275), 1.0));
}

void Test_Join()
{
	AssertTrue("both make it stronger", Near(TitanPowers_Join(2, 1.2, 1.5), 1.8));
	AssertTrue("but only to the limit", Near(TitanPowers_Join(2, 1.8, 1.8), 2.0));
	AssertTrue("a weapon over it keeps its own", Near(TitanPowers_Join(2, 5.0, 2.0), 5.0));
	AssertTrue("a slow robot slows it", Near(TitanPowers_Join(6, 0.5, 2.0), 1.0));
	AssertTrue("a fast weapon stays as fast", Near(TitanPowers_Join(6, 0.1, 0.6), 0.1));
	AssertTrue("regeneration adds up", Near(TitanPowers_Join(57, 3.0, 4.0), 7.0));
	AssertTrue("to its limit", Near(TitanPowers_Join(57, 8.0, 8.0), 10.0));
	AssertTrue("has it already", Near(TitanPowers_Join(208, 1.0, 1.0), 1.0));
	AssertTrue("the robot had it", Near(TitanPowers_Join(208, 0.0, 1.0), 1.0));
	AssertTrue("not in the list", Near(TitanPowers_Join(54, 0.9, 0.5), 0.9));
}

/** The strongest resistances together still let a quarter of every damage through. */
void Test_Resist()
{
	TitanWeaponRobot robot;
	int resists[] = { 60, 62, 64, 66, 205, 206, 412 };
	for (int i = 0; i < sizeof(resists); i++)
	{
		Give(robot, resists[i], 0.0);
	}
	float all = PowerOf(robot, 412);
	float ranged = PowerOf(robot, 205);
	AssertTrue("bullets", all * ranged * PowerOf(robot, 66) >= 0.25);
	AssertTrue("blasts", all * ranged * PowerOf(robot, 64) >= 0.25);
	AssertTrue("fire", all * ranged * PowerOf(robot, 60) >= 0.25);
	AssertTrue("melee", all * PowerOf(robot, 206) >= 0.25);
}

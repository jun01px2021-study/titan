// Tests of the robot's body an Exotic weapon gives (titan/weapon-body-rules,
// #1657): the health with its limits and its way over and back, the size and
// the model.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include <titan/weapon-body-rules>

public Plugin myinfo =
{
	name = "Titan tests: weapon body",
	author = "Titan",
	description = "SourceMod tests of titan/weapon-body-rules",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-weapon-body");
	Tests_Run("max health", Test_Health);
	Tests_Run("health keeps its part", Test_Part);
	Tests_Run("a switch heals nobody", Test_Switches);
	Tests_Run("size", Test_Scale);
	Tests_Run("model", Test_Model);
	Tests_End();
}

void Test_Health()
{
	AssertEq("a giant's own health in MvM", TitanBody_Health(5000, 300, false), 5000);
	AssertEq("a boss: the most there is", TitanBody_Health(60000, 300, false), TITAN_BODY_HEALTH_MAX);
	AssertEq("a weak robot takes nothing away", TitanBody_Health(2, 300, false), 300);
	AssertEq("not known", TitanBody_Health(0, 125, false), 125);
	AssertEq("a player with more already", TitanBody_Health(5000, 20000, false), 20000);
	AssertEq("against players a heavy", TitanBody_Health(5000, 300, true), 450);
	AssertEq("against players a scout", TitanBody_Health(1600, 125, true), 187);
	AssertEq("against players a small robot", TitanBody_Health(150, 125, true), 150);
}

void Test_Part()
{
	AssertEq("full", TitanBody_HealthOn(300, 300, 5000), 5000);
	AssertEq("half", TitanBody_HealthOn(150, 300, 5000), 2500);
	AssertEq("nearly dead", TitanBody_HealthOn(1, 300, 5000), 16);
	AssertEq("overheal is not made bigger", TitanBody_HealthOn(450, 300, 5000), 5000);
	AssertEq("overheal above the new max stays", TitanBody_HealthOn(450, 300, 400), 450);
	AssertEq("no more health", TitanBody_HealthOn(150, 300, 300), 150);
	AssertEq("full and back", TitanBody_HealthOff(5000, 300, 5000), 300);
	AssertEq("half and back", TitanBody_HealthOff(2500, 300, 5000), 150);
	AssertEq("alive stays alive", TitanBody_HealthOff(1, 300, 5000), 1);
	AssertEq("overheal goes", TitanBody_HealthOff(7500, 300, 5000), 300);
	AssertEq("dead stays dead", TitanBody_HealthOff(0, 300, 5000), 0);
	AssertEq("before TF2 told the max", TitanBody_HealthOn(150, 0, 5000), 150);
}

/** Out and in a hundred times: never a point more, never a point less. */
void Test_Switches()
{
	static const int maxes[] = { 126, 187, 450, 1600, 5000, 10000 };
	for (int m = 0; m < sizeof(maxes); m++)
	{
		int own = 125;
		for (int start = 1; start <= own; start += 4)
		{
			int health = start;
			for (int i = 0; i < 100; i++)
			{
				health = TitanBody_HealthOff(TitanBody_HealthOn(health, own, maxes[m]), own, maxes[m]);
			}
			char name[48];
			Format(name, sizeof(name), "%d of %d with %d", start, own, maxes[m]);
			AssertEq(name, health, start);
		}
	}
}

void Test_Scale()
{
	AssertTrue("a giant", TitanBody_Scale(1.75, false) == 1.75);
	AssertTrue("a boss fits through doors", TitanBody_Scale(3.0, false) == TITAN_BODY_SCALE_MAX);
	AssertTrue("a tiny robot", TitanBody_Scale(0.3, false) == TITAN_BODY_SCALE_MIN);
	AssertTrue("a normal one", TitanBody_Scale(1.0, false) == 1.0);
	AssertTrue("not known", TitanBody_Scale(0.0, false) == 1.0);
	AssertTrue("against players", TitanBody_Scale(1.75, true) == TITAN_BODY_SCALE_PVP);
}

void Test_Model()
{
	char model[64];
	AssertTrue("a heavy", TitanBody_Model(6, false, model, sizeof(model)));
	AssertStrEq("a heavy", model, "models/bots/heavy/bot_heavy.mdl");
	TitanBody_Model(6, true, model, sizeof(model));
	AssertStrEq("a giant heavy", model, "models/bots/heavy_boss/bot_heavy_boss.mdl");
	TitanBody_Model(5, true, model, sizeof(model));
	AssertStrEq("TF2 has no giant medic", model, "models/bots/medic/bot_medic.mdl");
	AssertFalse("no class", TitanBody_Model(0, true, model, sizeof(model)));
	AssertStrEq("no class, no model", model, "");
	AssertFalse("not a class", TitanBody_Model(10, false, model, sizeof(model)));
}

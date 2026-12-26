// Tests of titan-consumables/spinwheel_gravity.sp (#2582) in a real server: TF2's own multiplier is read back.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>

#include "harness.sp"
#include "../titan-consumables/spinwheel_gravity.sp"

public Plugin myinfo =
{
	name = "Titan tests: Spin the Wheel",
	author = "Titan",
	description = "SourceMod tests of titan-consumables/spinwheel_gravity.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-consumables-wheel");
	Tests_Run("The wheel's low gravity ends", Test_LowGravity);
	Tests_Run("A map's own gravity stays", Test_OwnGravity);
	Tests_End();
}

static void World(const char[] code)
{
	SetVariantString(code);
	AcceptEntityInput(0, "RunScriptCode");
}

/** The multiplier in percent, carried over in the world's health; -1 when the script did not run. */
static int Gravity()
{
	int health = GetEntProp(0, Prop_Data, "m_iHealth");
	SetEntProp(0, Prop_Data, "m_iHealth", -1);
	World("self.SetHealth((GetGravityMultiplier() * 100.0 + 0.5).tointeger())");
	int percent = GetEntProp(0, Prop_Data, "m_iHealth");
	SetEntProp(0, Prop_Data, "m_iHealth", health);
	return percent;
}

void Test_LowGravity()
{
	World("SetGravityMultiplier(0.25)");
	AssertEq("low gravity is on", Gravity(), 25);
	SpinWheel_ResetGravity();
	AssertEq("normal again", Gravity(), 100);
}

void Test_OwnGravity()
{
	World("SetGravityMultiplier(0.5)");
	SpinWheel_ResetGravity();
	int kept = Gravity();
	World("SetGravityMultiplier(1.0)");
	AssertEq("half gravity is kept", kept, 50);
}

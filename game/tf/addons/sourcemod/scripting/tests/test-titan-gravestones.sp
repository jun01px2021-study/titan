// Tests of the gravestones' pure parts (titan-hud/gravestones-pure.sp, #255):
// one stone per player, the server cap, and aiming at a stone.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/item-effects-data>

#include "harness.sp"
#include "../titan-hud/gravestones-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: gravestones",
	author = "Titan",
	description = "SourceMod tests of titan-hud/gravestones-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-gravestones");
	Tests_Run("Grave_PickSlot", Test_PickSlot);
	Tests_Run("Grave_LookDistance", Test_LookDistance);
	Tests_End();
}

void Test_PickSlot()
{
	int owners[TITAN_FX_GRAVESTONE_CAP];
	float until[TITAN_FX_GRAVESTONE_CAP];
	for (int death = 0; death < TITAN_FX_GRAVESTONE_CAP; death++)
	{
		int slot = Grave_PickSlot(owners, until, TITAN_FX_GRAVESTONE_CAP, 100 + death);
		AssertEq("the next free stone", slot, death);
		owners[slot] = 100 + death;
		until[slot] = 20.0 + float(death);
	}
	AssertEq("a player's second death moves their own stone",
		Grave_PickSlot(owners, until, TITAN_FX_GRAVESTONE_CAP, 105), 5);
	AssertEq("at the cap the oldest stone goes", Grave_PickSlot(owners, until, TITAN_FX_GRAVESTONE_CAP, 200), 0);
	until[0] = 90.0;
	AssertEq("the oldest is the one that ends first", Grave_PickSlot(owners, until, TITAN_FX_GRAVESTONE_CAP, 200), 1);
	owners[7] = 0;
	AssertEq("a freed stone is used first", Grave_PickSlot(owners, until, TITAN_FX_GRAVESTONE_CAP, 200), 7);
}

void Test_LookDistance()
{
	float eye[3], at[3];
	float dir[3] = { 1.0, 0.0, 0.0 };
	at[0] = 300.0;
	AssertTrue("straight at it", Grave_LookDistance(eye, dir, at, 600.0, 24.0) == 300.0);
	at[1] = 20.0;
	AssertTrue("just beside its middle", Grave_LookDistance(eye, dir, at, 600.0, 24.0) == 300.0);
	at[1] = 30.0;
	AssertTrue("past it", Grave_LookDistance(eye, dir, at, 600.0, 24.0) == -1.0);
	at[1] = 0.0;
	at[0] = 601.0;
	AssertTrue("too far", Grave_LookDistance(eye, dir, at, 600.0, 24.0) == -1.0);
	at[0] = -50.0;
	AssertTrue("behind", Grave_LookDistance(eye, dir, at, 600.0, 24.0) == -1.0);
}

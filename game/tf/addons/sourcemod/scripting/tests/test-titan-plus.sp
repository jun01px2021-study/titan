// Tests of the lost trail rules (titan-plus/lost_pure.sp, #1817): which values need Titan+, what a random
// pick may take and how players without Titan+ share the point limit; and of the names of the presets
// (titan-plus/lost_presets_pure.sp, #374).
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-plus/lost_pure.sp"
#include "../titan-plus/lost_presets_pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-plus",
	author = "Titan",
	description = "SourceMod tests of titan-plus/lost_pure.sp and lost_presets_pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-plus");
	Tests_Run("particle points", Test_Particles);
	Tests_Run("the special point", Test_Special);
	Tests_Run("random picks", Test_Roll);
	Tests_Run("the point limit", Test_Share);
	Tests_Run("preset names", Test_PresetName);
	Tests_Run("long preset names", Test_PresetNameLength);
	Tests_End();
}

void Test_Particles()
{
	// A list of 10 effects, taunt effects from 6 on.
	AssertFalse("off", Lost_ValueNeedsPlus(false, "", -1, 6));
	AssertFalse("random", Lost_ValueNeedsPlus(false, "Random", -1, 6));
	AssertFalse("the first hat effect", Lost_ValueNeedsPlus(false, "superrare_burning1", 0, 6));
	AssertFalse("the last hat effect", Lost_ValueNeedsPlus(false, "superrare_burning2", 5, 6));
	AssertTrue("the first taunt effect", Lost_ValueNeedsPlus(false, "utaunt_disco_party", 6, 6));
	AssertTrue("the last taunt effect", Lost_ValueNeedsPlus(false, "utaunt_beams_yellow", 9, 6));
	AssertTrue("a value that is not in the list", Lost_ValueNeedsPlus(false, "explosion_nuke", -1, 6));
}

void Test_Special()
{
	AssertFalse("off", Lost_ValueNeedsPlus(true, "", -1, 6));
	AssertTrue("random", Lost_ValueNeedsPlus(true, "Random", -1, 6));
	AssertTrue("an effect", Lost_ValueNeedsPlus(true, "3253", -1, 6));
}

void Test_Roll()
{
	AssertEq("without Titan+: hat effects only", Lost_RollSize(false, 6, 10), 6);
	AssertEq("with Titan+: the whole list", Lost_RollSize(true, 6, 10), 10);
}

void Test_Share()
{
	AssertEq("one wearer", Lost_PointShare(100, 1), 6);
	AssertEq("16 wearers have all six", Lost_PointShare(100, 16), 6);
	AssertEq("17 wearers", Lost_PointShare(100, 17), 5);
	AssertEq("20 wearers", Lost_PointShare(100, 20), 5);
	AssertEq("21 wearers", Lost_PointShare(100, 21), 4);
	AssertEq("32 wearers", Lost_PointShare(100, 32), 3);
	AssertEq("never less than one", Lost_PointShare(10, 32), 1);
	AssertEq("0 is no limit", Lost_PointShare(0, 32), 6);
	int over = 0;
	for (int wearers = 1; wearers <= 100; wearers++)
	{
		over += Lost_PointShare(100, wearers) * wearers > 100 ? 1 : 0;
	}
	AssertEq("never over the limit with up to 100 wearers", over, 0);
}

void Test_PresetName()
{
	char name[LOST_PRESET_NAME_LEN];
	AssertTrue("a name", Lost_CleanPresetName("Red setup", name, sizeof(name)));
	AssertStrEq("stays as it is", name, "Red setup");
	Lost_CleanPresetName("  Red \t  setup  ", name, sizeof(name));
	AssertStrEq("single spaces, none at the ends", name, "Red setup");
	Lost_CleanPresetName("\x07FF0000Red\x01", name, sizeof(name));
	AssertStrEq("no colour codes", name, "FF0000Red");
	AssertFalse("nothing visible", Lost_CleanPresetName(" \x03 \x01", name, sizeof(name)));
	AssertStrEq("is empty", name, "");
	AssertFalse("empty", Lost_CleanPresetName("", name, sizeof(name)));
}

void Test_PresetNameLength()
{
	char typed[256], want[256], name[LOST_PRESET_NAME_LEN];
	for (int i = 0; i < LOST_PRESET_NAME_MAX + 6; i++)
	{
		StrCat(typed, sizeof(typed), "🔥");
		if (i < LOST_PRESET_NAME_MAX)
		{
			StrCat(want, sizeof(want), "🔥");
		}
	}
	Lost_CleanPresetName(typed, name, sizeof(name));
	AssertStrEq("counts characters, not bytes", name, want);
	char small[8];
	Lost_CleanPresetName(typed, small, sizeof(small));
	AssertStrEq("a small buffer has whole characters", small, "🔥");
	Lost_CleanPresetName("12345678901234567890123 tail", name, sizeof(name));
	AssertStrEq("no space at the cut", name, "12345678901234567890123");
}

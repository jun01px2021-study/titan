// Tests of the perks the Idle server has (include/titan/rtd_idle.inc, #1816): every perk of RTD 2.5.5 is here once,
// on or off, and nothing that hurts, moves or shakes another player is on.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/rtd_idle>

#include "harness.sp"

public Plugin myinfo =
{
	name = "Titan tests: RTD on the Idle server",
	author = "Titan",
	description = "SourceMod tests of titan/rtd_idle.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-rtd-idle");
	Tests_Run("perks that reach others", Test_Others);
	Tests_Run("perks of the farm shop", Test_Shop);
	Tests_Run("perks for the roller alone", Test_Own);
	Tests_Run("other names", Test_Names);
	Tests_End();
}

/** They hurt, push, stun, shake or infect others, or put something in their way. */
void Test_Others()
{
	static const char perks[][] =
	{
		"toxic", "explode", "timebomb", "firetimebomb", "firebreath", "deadlyvoice", "necromash", "madaraswhistle",
		"pumpkintrail", "explosivearrows", "cursedprojectiles", "batswarm", "acallbeyond", "sunlightspear", "eldenstars",
		"homingprojectiles", "hatthrow", "scarybullets", "drugbullets", "sickness", "powerplay", "spawnsentry",
		"spawndispenser", "striptomelee", "frozen", "beacon", "longmelee"
	};
	AssertEq("how many", sizeof(perks), 27);
	for (int i = 0; i < sizeof(perks); i++)
	{
		AssertFalse(perks[i], TitanRtdIdle_Allowed(perks[i]));
	}
}

/** More damage to others, or what `!farmshop` has; also what heals or changes the team. */
void Test_Shop()
{
	static const char perks[][] =
	{
		"criticals", "teamcriticals", "luckysandvich", "powerfulhits", "fullriflecharge", "infiniteammo", "fasthands",
		"extrathrowables", "godmode", "increasedspeed", "flying", "fullubercharge", "overhealbonus", "teamautoheal"
	};
	AssertEq("how many", sizeof(perks), 14);
	for (int i = 0; i < sizeof(perks); i++)
	{
		AssertFalse(perks[i], TitanRtdIdle_Allowed(perks[i]));
	}
}

/** With the 27 and 14 above: all 82 perks of RTD 2.5.5. */
void Test_Own()
{
	static const char perks[][] =
	{
		"lowgravity", "invisibility", "infinitecloak", "snail", "ignition", "lowhealth", "drugged", "blind",
		"forcedtaunt", "monochromia", "earthquake", "funnyfeeling", "badsauce", "infinitejump", "bighead", "tinymann",
		"firework", "stronggravity", "eyeforaneye", "weakened", "extraammo", "suffocation", "outline", "vital",
		"nogravity", "strongrecoil", "cursed", "inclineproblem", "springshoes", "lag", "wastedroll", "mercsdietwice",
		"drunkwalk", "hellsreach", "vampire", "smite", "frog", "paranoia", "heavyrockets", "weaponmixup", "autoheal"
	};
	AssertEq("how many", sizeof(perks), 82 - 27 - 14);
	for (int i = 0; i < sizeof(perks); i++)
	{
		AssertTrue(perks[i], TitanRtdIdle_Allowed(perks[i]));
	}
}

void Test_Names()
{
	AssertFalse("a perk of a newer RTD", TitanRtdIdle_Allowed("somethingnew"));
	AssertFalse("no token", TitanRtdIdle_Allowed(""));
	AssertFalse("a part of a token", TitanRtdIdle_Allowed("head"));
}

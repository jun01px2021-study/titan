// Tests of the buff briefcase's rules (titan-mvm/ma-bonus-pure.sp, #1792): the maps it stays off,
// when one comes and goes, who stands on it and who gets the buff.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/ma-bonus-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm buff briefcase",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/ma-bonus-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-ma-bonus");
	Tests_Run("MaBonus_OwnIntel", Test_OwnIntel);
	Tests_Run("MaBonus_Step", Test_Step);
	Tests_Run("MaBonus_Touches", Test_Touches);
	Tests_Run("MaBonus_Reaches", Test_Reaches);
	Tests_End();
}

void Test_OwnIntel()
{
	AssertTrue("Machine Attacks", MaBonus_OwnIntel("mvm_ma_ep1"));
	AssertTrue("a workshop path", MaBonus_OwnIntel("workshop/mvm_ma_ep2.ugc123"));
	AssertTrue("the long prefix", MaBonus_OwnIntel("mvm_machine_attacks_ep2"));
	AssertFalse("a regular map", MaBonus_OwnIntel("mvm_mannworks"));
	AssertFalse("a map that starts alike", MaBonus_OwnIntel("mvm_mannhattan"));
}

void Test_Step()
{
	AssertTrue("too early", MaBonus_Step(false, false, 100.0, 190.0, 0.0) == MaBonusStep_Wait);
	AssertTrue("due", MaBonus_Step(false, false, 190.0, 190.0, 0.0) == MaBonusStep_Place);
	AssertTrue("due, but the supply quest's is out", MaBonus_Step(false, true, 200.0, 190.0, 0.0) == MaBonusStep_Wait);
	AssertTrue("it lies there", MaBonus_Step(true, false, 200.0, 280.0, 235.0) == MaBonusStep_Take);
	AssertTrue("never a second one", MaBonus_Step(true, false, 290.0, 280.0, 300.0) == MaBonusStep_Take);
	AssertTrue("nobody took it", MaBonus_Step(true, false, 235.0, 280.0, 235.0) == MaBonusStep_Expire);
	AssertTrue("the supply quest starts", MaBonus_Step(true, true, 200.0, 280.0, 235.0) == MaBonusStep_Yield);
}

void Test_Touches()
{
	float box[3] = { 100.0, 100.0, 50.0 };
	float on[3] = { 120.0, 90.0, 52.0 };
	float beside[3] = { 170.0, 100.0, 50.0 };
	float above[3] = { 100.0, 100.0, 140.0 };
	AssertTrue("on it", MaBonus_Touches(on, box));
	AssertFalse("70 units beside it", MaBonus_Touches(beside, box));
	AssertFalse("a floor above it", MaBonus_Touches(above, box));
}

void Test_Reaches()
{
	float taker[3] = { 0.0, 0.0, 0.0 };
	float near[3] = { 500.0, 0.0, 0.0 };
	float far[3] = { 700.0, 0.0, 0.0 };
	AssertTrue("the taker has the crits", MaBonus_Reaches(MaBonus_Self, true, taker, taker));
	AssertFalse("nobody else has them", MaBonus_Reaches(MaBonus_Self, false, taker, near));
	AssertTrue("a teammate nearby", MaBonus_Reaches(MaBonus_Aura, false, taker, near));
	AssertTrue("the same for defense", MaBonus_Reaches(MaBonus_Guard, false, taker, near));
	AssertFalse("too far away", MaBonus_Reaches(MaBonus_Aura, false, taker, far));
}

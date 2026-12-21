// Tests of the pure rules of titan-mvm's Chaos mode (titan-mvm/chaos-pure.sp, #693): where it runs,
// the yes/no vote (not voting is a no, more than 60% needed), the effect pools, the repeatable
// boost, healing and the timed pulses.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/chaos-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm Chaos",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/chaos-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-chaos");
	Tests_Run("Chaos_AllowedOn", Test_AllowedOn);
	Tests_Run("Chaos_YesVotes", Test_YesVotes);
	Tests_Run("Chaos_VotePasses", Test_VotePasses);
	Tests_Run("Chaos_PoolLeft", Test_PoolLeft);
	Tests_Run("Chaos_PoolNth", Test_PoolNth);
	Tests_Run("Chaos_BoostFactor", Test_BoostFactor);
	Tests_Run("Chaos_Heal", Test_Heal);
	Tests_Run("Chaos_PulseNow", Test_PulseNow);
	Tests_Run("Chaos_CycleDue", Test_CycleDue);
	Tests_Run("Chaos names", Test_Names);
	Tests_End();
}

void Test_AllowedOn()
{
	AssertTrue("Machine Attacks map", Chaos_AllowedOn("mvm_ma_ghost_town_rc3", "mvm_ma_ghost_town_rc3_normal"));
	AssertTrue("any case", Chaos_AllowedOn("MVM_MA_Example", ""));
	AssertTrue("Nightmare mission", Chaos_AllowedOn("mvm_ghost_town", "mvm_ghost_town_exp_the_true_nightmare"));
	AssertTrue("Nightmare in caps", Chaos_AllowedOn("mvm_highrise", "mvm_highrise_exp_Nightmare"));
	AssertFalse("normal mission", Chaos_AllowedOn("mvm_ghost_town", "mvm_ghost_town_adv_advanced"));
	AssertFalse("ma_ not at the start", Chaos_AllowedOn("mvm_drama_b1", "mvm_drama_b1_int_one"));
	AssertFalse("no popfile off Machine Attacks", Chaos_AllowedOn("mvm_decoy", ""));
	// #1291: a 666 mission is a Nightmare one by its difficulty, not its file name.
	AssertTrue("Ghost Town 666", Chaos_AllowedOn("mvm_ghost_town", "mvm_ghost_town_666", "666"));
	AssertTrue("Caliginous Caper", Chaos_AllowedOn("mvm_ghost_town", "mvm_ghost_town", "666"));
	AssertFalse("Expert is no Nightmare", Chaos_AllowedOn("mvm_coaltown", "mvm_coaltown_expert1", "Expert"));
	AssertTrue("666 tier", Chaos_IsNightmare("mvm_x_666_hell", "666"));
	AssertTrue("nightmare name, tier not known", Chaos_IsNightmare("mvm_x_exp_nightmare", ""));
	AssertFalse("Advanced", Chaos_IsNightmare("mvm_x_adv_666_hell_overdrive", "Advanced"));
}

void Test_YesVotes()
{
	AssertEq("yes won", Chaos_YesVotes(0, 4, 5), 4);
	AssertEq("no won", Chaos_YesVotes(1, 4, 5), 1);
	AssertEq("all no", Chaos_YesVotes(1, 3, 3), 0);
}

void Test_VotePasses()
{
	AssertTrue("4 of 6", Chaos_VotePasses(4, 6, 0.6));
	AssertFalse("3 of 5 is 60%, not more", Chaos_VotePasses(3, 5, 0.6));
	AssertFalse("2 yes, 1 no, 3 silent", Chaos_VotePasses(2, 6, 0.6));
	AssertTrue("1 of 1", Chaos_VotePasses(1, 1, 0.6));
	AssertFalse("no voters", Chaos_VotePasses(0, 0, 0.6));
}

void Test_PoolLeft()
{
	AssertEq("full", Chaos_PoolLeft(0, CHAOS_RED_COUNT), CHAOS_RED_COUNT);
	AssertEq("two taken", Chaos_PoolLeft((1 << 0) | (1 << 3), CHAOS_RED_COUNT), CHAOS_RED_COUNT - 2);
	AssertEq("empty", Chaos_PoolLeft((1 << CHAOS_BOT_COUNT) - 1, CHAOS_BOT_COUNT), 0);
	AssertEq("bits past the pool", Chaos_PoolLeft(1 << 20, CHAOS_BOT_COUNT), CHAOS_BOT_COUNT);
}

void Test_PoolNth()
{
	int taken = (1 << 0) | (1 << 2);
	AssertEq("first left", Chaos_PoolNth(taken, 5, 0), 1);
	AssertEq("second left", Chaos_PoolNth(taken, 5, 1), 3);
	AssertEq("last left", Chaos_PoolNth(taken, 5, 2), 4);
	AssertEq("past the end", Chaos_PoolNth(taken, 5, 3), -1);
	AssertEq("empty pool", Chaos_PoolNth(31, 5, 0), -1);
}

void Test_BoostFactor()
{
	AssertEq("none", RoundToNearest(Chaos_BoostFactor(0) * 100.0), 100);
	AssertEq("3 stacks", RoundToNearest(Chaos_BoostFactor(3) * 100.0), 130);
	AssertEq("capped", RoundToNearest(Chaos_BoostFactor(CHAOS_BOOST_MAX + 5) * 100.0), 200);
	AssertEq("negative", RoundToNearest(Chaos_BoostFactor(-2) * 100.0), 100);
}

void Test_Heal()
{
	AssertEq("3% of 300", Chaos_Heal(100, 300, 0.03), 109);
	AssertEq("not past max", Chaos_Heal(295, 300, 0.03), 300);
	AssertEq("full stays", Chaos_Heal(300, 300, 0.03), 300);
	AssertEq("overhealed stays", Chaos_Heal(450, 300, 0.03), 450);
	AssertEq("dead stays", Chaos_Heal(0, 300, 0.03), 0);
	AssertEq("at least 1", Chaos_Heal(10, 20, 0.01), 11);
}

void Test_PulseNow()
{
	AssertFalse("not on the second it came", Chaos_PulseNow(0, 20));
	AssertFalse("between", Chaos_PulseNow(19, 20));
	AssertTrue("every 20", Chaos_PulseNow(20, 20));
	AssertTrue("again", Chaos_PulseNow(40, 20));
	AssertFalse("no period", Chaos_PulseNow(20, 0));
}

void Test_CycleDue()
{
	AssertFalse("start", Chaos_CycleDue(0, 60));
	AssertFalse("59 s", Chaos_CycleDue(59, 60));
	AssertTrue("60 s", Chaos_CycleDue(60, 60));
	AssertTrue("120 s", Chaos_CycleDue(120, 60));
	AssertFalse("no cycle", Chaos_CycleDue(60, 0));
}

void Test_Names()
{
	for (int i = 0; i < CHAOS_RED_COUNT; i++)
	{
		AssertTrue("defender effect named", g_sChaosRedNames[i][0] != '\0' && g_sChaosRedInfo[i][0] != '\0');
	}
	for (int i = 0; i < CHAOS_BOT_COUNT; i++)
	{
		AssertTrue("robot effect named", g_sChaosBotNames[i][0] != '\0' && g_sChaosBotInfo[i][0] != '\0');
	}
	AssertTrue("3 picks fit the pool", CHAOS_PICKS <= CHAOS_RED_COUNT);
}

// Tests of the kill race rules (titan-missions/sidequest-kills-pure.sp, #941
// items 2, 8, 9, 10): Wanted, King's guard, Merasmus' wager and Pumpkin
// harvest. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-rules-race.sp"
#include "../titan-missions/sidequest-kills-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions kill races",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-kills-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sidequests-kills");
	Tests_Run("SideQuest_KillKinds", Test_KillKinds);
	Tests_Run("SideQuest_IsEnemyKill", Test_IsEnemyKill);
	Tests_Run("SideQuest_IsHeadshot", Test_IsHeadshot);
	Tests_Run("SideQuest_IsPumpkinKill", Test_IsPumpkinKill);
	Tests_Run("SideQuest_WagerCounts", Test_WagerCounts);
	Tests_Run("SideQuest_WagerPick", Test_WagerPick);
	Tests_Run("SideQuest_TopFragger", Test_TopFragger);
	Tests_Run("SideQuest_WantedWinner", Test_WantedWinner);
	Tests_Run("SideQuest_KingWinner", Test_KingWinner);
	Tests_Run("SideQuest_PumpkinTarget", Test_PumpkinTarget);
	Tests_Run("SideQuest_KillScoreText", Test_KillScoreText);
	Tests_Run("SideQuest_PumpkinScoreText", Test_PumpkinScoreText);
	Tests_Run("SQ_PUMPKIN_GOAL", Test_PumpkinGoal);
	Tests_End();
}

void Test_KillKinds()
{
	AssertEq("wanted id", SideQuest_KindFromId("wanted"), SQ_KIND_WANTED);
	AssertEq("king id", SideQuest_KindFromId("King"), SQ_KIND_KING);
	AssertEq("wager id", SideQuest_KindFromId("WAGER"), SQ_KIND_WAGER);
	AssertEq("pumpkin id", SideQuest_KindFromId("pumpkin"), SQ_KIND_PUMPKIN);
	AssertEq("wanted is 16", SQ_KIND_WANTED, 16);
	AssertEq("pumpkin is 19", SQ_KIND_PUMPKIN, 19);
	AssertTrue("wanted is a race", SideQuest_IsRaceKind(SQ_KIND_WANTED));
	AssertTrue("king is a race", SideQuest_IsRaceKind(SQ_KIND_KING));
	AssertTrue("wager is a race", SideQuest_IsRaceKind(SQ_KIND_WAGER));
	AssertTrue("pumpkin is a race", SideQuest_IsRaceKind(SQ_KIND_PUMPKIN));
	AssertTrue("wanted is a kill race", SideQuest_IsKillRace(SQ_KIND_WANTED));
	AssertTrue("pumpkin is a kill race", SideQuest_IsKillRace(SQ_KIND_PUMPKIN));
	AssertFalse("hot zone is not a kill race", SideQuest_IsKillRace(SQ_KIND_HOTZONE));
	AssertFalse("crate is not a kill race", SideQuest_IsKillRace(SQ_KIND_CRATE));
	AssertTrue("target elimination is a kill race", SideQuest_IsKillRace(SQ_KIND_TARGET));
	AssertTrue("the quiz runs with them", SideQuest_IsKillRace(SQ_KIND_QUIZ));
	AssertTrue("the quick kinds run with them", SideQuest_IsKillRace(SQ_KIND_REVERSE));
	AssertFalse("none", SideQuest_IsKillRace(SQ_KIND_NONE));
}

void Test_IsEnemyKill()
{
	AssertTrue("red kills blu", SideQuest_IsEnemyKill(SQ_TEAM_BLU, SQ_TEAM_RED, false));
	AssertTrue("blu kills red", SideQuest_IsEnemyKill(SQ_TEAM_RED, SQ_TEAM_BLU, false));
	AssertFalse("suicide", SideQuest_IsEnemyKill(SQ_TEAM_RED, SQ_TEAM_BLU, true));
	AssertFalse("same team", SideQuest_IsEnemyKill(SQ_TEAM_RED, SQ_TEAM_RED, false));
	AssertFalse("world", SideQuest_IsEnemyKill(SQ_TEAM_RED, 0, false));
	AssertFalse("spectator", SideQuest_IsEnemyKill(1, SQ_TEAM_BLU, false));
}

void Test_IsHeadshot()
{
	AssertTrue("headshot", SideQuest_IsHeadshot(SQ_CUSTOM_HEADSHOT));
	AssertTrue("penetrating", SideQuest_IsHeadshot(SQ_CUSTOM_PENETRATE_HEADSHOT));
	AssertTrue("decapitation", SideQuest_IsHeadshot(SQ_CUSTOM_HEADSHOT_DECAPITATION));
	AssertFalse("body shot", SideQuest_IsHeadshot(0));
	AssertFalse("backstab", SideQuest_IsHeadshot(2));
	AssertFalse("pumpkin", SideQuest_IsHeadshot(SQ_CUSTOM_PUMPKIN_BOMB));
}

void Test_IsPumpkinKill()
{
	AssertTrue("kill type", SideQuest_IsPumpkinKill(SQ_CUSTOM_PUMPKIN_BOMB, false));
	AssertTrue("inflictor", SideQuest_IsPumpkinKill(0, true));
	AssertFalse("neither", SideQuest_IsPumpkinKill(0, false));
	AssertFalse("headshot", SideQuest_IsPumpkinKill(SQ_CUSTOM_HEADSHOT, false));
}

void Test_WagerCounts()
{
	AssertTrue("melee", SideQuest_WagerCounts(SQ_WAGER_MELEE, true, 0, false, false));
	AssertFalse("not melee", SideQuest_WagerCounts(SQ_WAGER_MELEE, false, 0, true, true));
	AssertTrue("headshot", SideQuest_WagerCounts(SQ_WAGER_HEADSHOT, false, SQ_CUSTOM_HEADSHOT, false, false));
	AssertFalse("body shot", SideQuest_WagerCounts(SQ_WAGER_HEADSHOT, false, 0, false, false));
	AssertTrue("airshot", SideQuest_WagerCounts(SQ_WAGER_AIRSHOT, false, 0, true, true));
	AssertFalse("hitscan in the air", SideQuest_WagerCounts(SQ_WAGER_AIRSHOT, false, 0, true, false));
	AssertFalse("rocket on the ground", SideQuest_WagerCounts(SQ_WAGER_AIRSHOT, false, 0, false, true));
	AssertFalse("unknown challenge", SideQuest_WagerCounts(SQ_WAGER_COUNT, true, SQ_CUSTOM_HEADSHOT, true, true));
}

void Test_WagerPick()
{
	AssertEq("0", SideQuest_WagerPick(0), SQ_WAGER_MELEE);
	AssertEq("1", SideQuest_WagerPick(1), SQ_WAGER_HEADSHOT);
	AssertEq("5", SideQuest_WagerPick(5), SQ_WAGER_AIRSHOT);
	AssertEq("negative", SideQuest_WagerPick(-4), SQ_WAGER_HEADSHOT);
	AssertStrEq("name", g_sSqWagerNames[SQ_WAGER_AIRSHOT], "airshots");
	AssertStrEq("call", g_sSqWagerCalls[SQ_WAGER_MELEE], "MELEE ONLY");
}

void Test_TopFragger()
{
	int frags[4] = { 3, 7, 7, 1 };
	bool all[4] = { true, true, true, true };
	bool noneOk[4];
	bool skipTop[4] = { true, false, true, true };
	AssertEq("tie roll 0", SideQuest_TopFragger(frags, all, 4, 0), 1);
	AssertEq("tie roll 1", SideQuest_TopFragger(frags, all, 4, 1), 2);
	AssertEq("tie roll wraps", SideQuest_TopFragger(frags, all, 4, 3), 2);
	AssertEq("tie negative roll", SideQuest_TopFragger(frags, all, 4, -2), 1);
	AssertEq("one skipped", SideQuest_TopFragger(frags, skipTop, 4, 1), 2);
	AssertEq("nobody", SideQuest_TopFragger(frags, noneOk, 4, 0), -1);
	AssertEq("empty", SideQuest_TopFragger(frags, all, 0, 0), -1);
	int zero[3];
	bool two[3] = { false, true, true };
	AssertEq("all zero picks an eligible one", SideQuest_TopFragger(zero, two, 3, 0), 1);
}

void Test_WantedWinner()
{
	AssertEq("running", SideQuest_WantedWinner(SQ_TEAM_RED, 0, false), 0);
	AssertEq("blu killed red's", SideQuest_WantedWinner(SQ_TEAM_RED, SQ_TEAM_BLU, false), SQ_TEAM_BLU);
	AssertEq("kill beats the clock", SideQuest_WantedWinner(SQ_TEAM_RED, SQ_TEAM_BLU, true), SQ_TEAM_BLU);
	AssertEq("survived", SideQuest_WantedWinner(SQ_TEAM_BLU, 0, true), SQ_TEAM_BLU);
	AssertEq("own team kill ignored", SideQuest_WantedWinner(SQ_TEAM_RED, SQ_TEAM_RED, false), 0);
}

void Test_KingWinner()
{
	AssertEq("red fell", SideQuest_KingWinner(SQ_TEAM_RED), SQ_TEAM_BLU);
	AssertEq("blu fell", SideQuest_KingWinner(SQ_TEAM_BLU), SQ_TEAM_RED);
	AssertEq("none fell", SideQuest_KingWinner(0), 0);
	AssertEq("spectator", SideQuest_KingWinner(1), 0);
}

void Test_PumpkinTarget()
{
	AssertEq("nobody", SideQuest_PumpkinTarget(0), SQ_PUMPKIN_MIN);
	AssertEq("2", SideQuest_PumpkinTarget(2), 6);
	AssertEq("12", SideQuest_PumpkinTarget(12), 10);
	AssertEq("cap", SideQuest_PumpkinTarget(32), SQ_PUMPKIN_MAX);
	AssertEq("negative", SideQuest_PumpkinTarget(-3), SQ_PUMPKIN_MIN);
}

void Test_KillScoreText()
{
	char text[48];
	SideQuest_KillScoreText(3.0, 1.0, "headshots", text, sizeof(text));
	AssertStrEq("score", text, "RED 3 / BLU 1 headshots");
	SideQuest_KillScoreText(0.0, 0.0, "pumpkin kills", text, sizeof(text));
	AssertStrEq("zero", text, "RED 0 / BLU 0 pumpkin kills");
}

void Test_PumpkinScoreText()
{
	char text[64];
	SideQuest_PumpkinScoreText(0.0, 0.0, 0, 0, text, sizeof(text));
	AssertStrEq("start", text, "RED 0 / BLU 0 points (0 / 0 pumpkins)");
	// RED destroyed 4 and its blasts killed 1 enemy; BLU destroyed 1.
	SideQuest_PumpkinScoreText(4.0 * SQ_PUMPKIN_HARVEST_POINTS + SQ_PUMPKIN_BLAST_POINTS, SQ_PUMPKIN_HARVEST_POINTS, 4, 1, text, sizeof(text));
	AssertStrEq("harvest and bonus", text, "RED 5 / BLU 1 points (4 / 1 pumpkins)");
}

void Test_PumpkinGoal()
{
	AssertEq("says destroy pumpkins", StrContains(SQ_PUMPKIN_GOAL, "Destroy pumpkins"), 0);
	AssertTrue("fits the goal line (SQ_GOAL_LEN 96)", strlen(SQ_PUMPKIN_GOAL) < 96);
	AssertEq("a destroy scores", RoundToFloor(SQ_PUMPKIN_HARVEST_POINTS), 1);
	AssertEq("a blast kill is a bonus", RoundToFloor(SQ_PUMPKIN_BLAST_POINTS), 1);
}

// Tests of the PvP race rules of the one-team side quests
// (titan-missions/sidequest-rules-duel.sp, #1274): which way a quest runs,
// first-to and survival results, the shared goals and the race score units.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-rules-race.sp"
#include "../titan-missions/sidequest-rules-duel.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions PvP races",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-rules-duel.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sq-duel");
	Tests_Run("SideQuest_PlayMode", Test_PlayMode);
	Tests_Run("SideQuest_IsBothTeams", Test_BothTeams);
	Tests_Run("SideQuest_DuelFirst", Test_DuelFirst);
	Tests_Run("SideQuest_DuelSurvive", Test_DuelSurvive);
	Tests_Run("SideQuest_DuelCount", Test_DuelCount);
	Tests_Run("SideQuest_DuelDefendStep", Test_DuelDefendStep);
	Tests_Run("SideQuest_DuelPercent", Test_DuelPercent);
	Tests_Run("SideQuest_RaceScoreUnit (one-team kinds)", Test_ScoreUnit);
	Tests_Run("SideQuest_DuelFits", Test_DuelFits);
	Tests_End();
}

void Test_PlayMode()
{
	AssertEq("PvP: escort races", SideQuest_PlayMode(SQ_KIND_ESCORT, true, false), SQ_MODE_RACE);
	AssertEq("PvP: last stand races", SideQuest_PlayMode(SQ_KIND_LASTSTAND, true, false), SQ_MODE_RACE);
	AssertEq("staff named a team: one team", SideQuest_PlayMode(SQ_KIND_CAPTURE, true, true), SQ_MODE_TEAM);
	AssertEq("one-team server: one team", SideQuest_PlayMode(SQ_KIND_DEFEND, false, false), SQ_MODE_TEAM);
	AssertEq("#941 race kinds always race", SideQuest_PlayMode(SQ_KIND_HOTZONE, false, true), SQ_MODE_RACE);
	AssertEq("MvM-only kinds keep one team", SideQuest_PlayMode(SQ_KIND_GIANT, true, false), SQ_MODE_TEAM);
	AssertEq("MvM boss keeps one team", SideQuest_PlayMode(SQ_KIND_TANK, false, false), SQ_MODE_TEAM);
	AssertEq("target elimination races", SideQuest_PlayMode(SQ_KIND_TARGET, true, false), SQ_MODE_RACE);
	AssertEq("two teams: a quiz race", SideQuest_PlayMode(SQ_KIND_QUIZ, true, false), SQ_MODE_RACE);
	AssertEq("a named team changes nothing", SideQuest_PlayMode(SQ_KIND_MATH, true, true), SQ_MODE_RACE);
	AssertEq("one-team server: that team answers", SideQuest_PlayMode(SQ_KIND_QUIZ, false, false), SQ_MODE_TEAM);
	AssertEq("Titan.TF says is for both teams", SideQuest_PlayMode(SQ_KIND_SIMON, true, false), SQ_MODE_COOP);
	AssertEq("Titan.TF says with a named team", SideQuest_PlayMode(SQ_KIND_SIMON, true, true), SQ_MODE_COOP);
	AssertEq("Titan.TF says with one team on", SideQuest_PlayMode(SQ_KIND_SIMON, false, false), SQ_MODE_COOP);
	AssertTrue("the tank is a boss", SideQuest_IsBossKind(SQ_KIND_TANK));
	AssertFalse("capture is no boss", SideQuest_IsBossKind(SQ_KIND_CAPTURE));
}

/** The site refuses a win for both teams of every kind but the shared ones (TEAM_CONTRACT_SHARED, #1945, #1245). */
void Test_BothTeams()
{
	for (int kind = 0; kind < SQ_KIND_COUNT; kind++)
	{
		char what[64];
		FormatEx(what, sizeof(what), "kind %d: a co-op win", kind);
		AssertEq(what, SideQuest_IsBothTeams(kind, true, false, true), kind == SQ_KIND_TANK || kind == SQ_KIND_SIMON);
	}
	AssertFalse("a won race has one winner", SideQuest_IsBothTeams(SQ_KIND_HOTZONE, false, true, true));
	AssertTrue("a race nobody won", SideQuest_IsBothTeams(SQ_KIND_HOTZONE, false, true, false));
	AssertTrue("a co-op quiz nobody got", SideQuest_IsBothTeams(SQ_KIND_QUIZ, true, false, false));
	AssertFalse("a one-team contract", SideQuest_IsBothTeams(SQ_KIND_GIANT, false, false, true));
}

void Test_DuelFirst()
{
	AssertEq("running", SideQuest_DuelFirst(false, false, 10.0, 5.0, false), 0);
	AssertEq("RED done", SideQuest_DuelFirst(true, false, 25.0, 5.0, false), SQ_TEAM_RED);
	AssertEq("BLU done", SideQuest_DuelFirst(false, true, 5.0, 25.0, false), SQ_TEAM_BLU);
	AssertEq("done beats the clock", SideQuest_DuelFirst(false, true, 5.0, 25.0, true), SQ_TEAM_BLU);
	AssertEq("both done: the higher score", SideQuest_DuelFirst(true, true, 26.0, 25.0, false), SQ_TEAM_RED);
	AssertEq("both done, a tie fails", SideQuest_DuelFirst(true, true, 25.0, 25.5, false), -1);
	AssertEq("the clock ran out first", SideQuest_DuelFirst(false, false, 24.0, 3.0, true), -1);
}

void Test_DuelSurvive()
{
	AssertEq("running", SideQuest_DuelSurvive(false, false, 80.0, 40.0, false), 0);
	AssertEq("RED fell: BLU wins", SideQuest_DuelSurvive(true, false, 0.0, 40.0, false), SQ_TEAM_BLU);
	AssertEq("BLU fell: RED wins", SideQuest_DuelSurvive(false, true, 80.0, 0.0, false), SQ_TEAM_RED);
	AssertEq("both fell", SideQuest_DuelSurvive(true, true, 0.0, 0.0, false), -1);
	AssertEq("clock: more left wins", SideQuest_DuelSurvive(false, false, 30.0, 70.0, true), SQ_TEAM_BLU);
	AssertEq("clock: a tie fails", SideQuest_DuelSurvive(false, false, 50.0, 50.9, true), -1);
}

void Test_DuelCount()
{
	AssertEq("one a side: the base", SideQuest_DuelCount(4, 1, 1, 20), 4);
	AssertEq("average team of 6", SideQuest_DuelCount(4, 6, 6, 20), 9);
	AssertEq("uneven teams round up", SideQuest_DuelCount(4, 5, 6, 20), 9);
	AssertEq("capped", SideQuest_DuelCount(4, 16, 16, 12), 12);
}

void Test_DuelDefendStep()
{
	AssertTrue("empty spot keeps", SideQuest_DuelDefendStep(100.0, 0, 0, 4.0, 0.5) == 100.0);
	AssertTrue("defended spot keeps", SideQuest_DuelDefendStep(100.0, 1, 3, 4.0, 0.5) == 100.0);
	AssertTrue("two enemies alone drain", SideQuest_DuelDefendStep(100.0, 0, 2, 4.0, 0.5) == 96.0);
	AssertTrue("never below 0", SideQuest_DuelDefendStep(1.0, 0, 4, 4.0, 0.5) == 0.0);
}

void Test_DuelPercent()
{
	AssertTrue("none of nobody", SideQuest_DuelPercent(0, 0) == 0.0);
	AssertTrue("2 of 3", SideQuest_DuelPercent(2, 3) == 66.0);
	AssertTrue("all", SideQuest_DuelPercent(4, 4) == 100.0);
}

void Test_ScoreUnit()
{
	AssertEq("capture counts percent (#1277)", SideQuest_RaceScoreUnit(SQ_KIND_CAPTURE), SQ_SCORE_PERCENT);
	AssertEq("destroy counts kills", SideQuest_RaceScoreUnit(SQ_KIND_DESTROY), SQ_SCORE_COUNT);
	AssertEq("crits counts kills", SideQuest_RaceScoreUnit(SQ_KIND_CRITS), SQ_SCORE_COUNT);
	AssertEq("line counts crossings", SideQuest_RaceScoreUnit(SQ_KIND_LINE), SQ_SCORE_COUNT);
	AssertEq("escort counts percent", SideQuest_RaceScoreUnit(SQ_KIND_ESCORT), SQ_SCORE_PERCENT);
	AssertEq("defend counts percent", SideQuest_RaceScoreUnit(SQ_KIND_DEFEND), SQ_SCORE_PERCENT);
	AssertEq("medic counts percent", SideQuest_RaceScoreUnit(SQ_KIND_MEDIC), SQ_SCORE_PERCENT);
	AssertEq("last stand counts percent", SideQuest_RaceScoreUnit(SQ_KIND_LASTSTAND), SQ_SCORE_PERCENT);
}

void Test_DuelFits()
{
	AssertEq("escort needs two NPCs", SideQuest_DuelNpcs(SQ_KIND_ESCORT), 2);
	AssertEq("medic needs two NPCs", SideQuest_DuelNpcs(SQ_KIND_MEDIC), 2);
	AssertEq("capture needs none", SideQuest_DuelNpcs(SQ_KIND_CAPTURE), 0);
	AssertTrue("two slots free: race", SideQuest_DuelFits(SQ_KIND_PROTECT, 29, 0, 3, 32));
	AssertFalse("one slot free: one team", SideQuest_DuelFits(SQ_KIND_PROTECT, 30, 0, 3, 32));
	AssertFalse("NPC cap: one team", SideQuest_DuelFits(SQ_KIND_ESCORT, 10, 2, 3, 32));
	AssertTrue("no NPC: always", SideQuest_DuelFits(SQ_KIND_DEFEND, 31, 3, 3, 32));
}

// Tests of the rules of the spy operation (titan-spyops/rules-pure.sp, titantf/titan#379).
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-defuse-rules.sp"
#include "../titan-spyops/rules-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-spyops",
	author = "Titan",
	description = "SourceMod tests of titan-spyops/rules-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-spyops");
	Tests_Run("What a contact says when", Test_Talk);
	Tests_Run("The bar of a team", Test_Defuse);
	Tests_Run("The winner", Test_Winner);
	Tests_Run("The zone", Test_Zone);
	Tests_Run("Percent and clock", Test_Text);
	Tests_Run("Maps and modes", Test_Where);
	Tests_Run("Enough players", Test_Players);
	Tests_Run("Who is paid", Test_Paid);
	Tests_End();
}

void Test_Talk()
{
	AssertEq("nobody listened yet", Rules_TalkLine(0), -1);
	AssertEq("the first line at once", Rules_TalkLine(1), 0);
	AssertEq("time to read it", Rules_TalkLine(2), -1);
	AssertEq("still", Rules_TalkLine(4), -1);
	AssertEq("the second after two seconds", Rules_TalkLine(5), 1);
	AssertEq("the third", Rules_TalkLine(9), 2);
	AssertTrue("not over before the last line", !Rules_TalkDone(8, 3));
	AssertTrue("over with the last line", Rules_TalkDone(9, 3));
	AssertTrue("a single line", Rules_TalkDone(1, 1));
	AssertTrue("a single line not heard", !Rules_TalkDone(0, 1));
}

void Test_Defuse()
{
	AssertTrue("full speed with the wire", Rules_DefuseStep(0.0, 15.0, 1, 0, 1.0, true) == 1.0);
	AssertTrue("half without", Rules_DefuseStep(0.0, 15.0, 1, 0, 1.0, false) == 0.5);
	AssertTrue("two are faster", Rules_DefuseStep(0.0, 15.0, 2, 0, 1.0, true) == 1.5);
	AssertTrue("an enemy pauses it", Rules_DefuseStep(4.0, 15.0, 2, 1, 1.0, true) == 4.0);
	AssertTrue("an empty zone slips", Rules_DefuseStep(4.0, 15.0, 0, 0, 1.0, true) == 3.5);
	AssertTrue("the same without the wire", Rules_DefuseStep(4.0, 15.0, 0, 0, 1.0, false) == 3.5);
	AssertTrue("never below nothing", Rules_DefuseStep(0.2, 15.0, 0, 0, 1.0, true) == 0.0);
	AssertTrue("never above full", Rules_DefuseStep(14.9, 15.0, 3, 0, 1.0, true) == 15.0);
}

void Test_Winner()
{
	AssertEq("nobody", Rules_Winner(14.9, 3.0, 15.0), -1);
	AssertEq("RED", Rules_Winner(15.0, 3.0, 15.0), 0);
	AssertEq("BLU", Rules_Winner(3.0, 15.0, 15.0), 1);
	AssertEq("no goal", Rules_Winner(0.0, 0.0, 0.0), -1);
}

void Test_Zone()
{
	float at[3] = { 100.0, 200.0, 0.0 };
	float pos[3] = { 100.0, 340.0, 10.0 };
	AssertTrue("near", Rules_InZone(pos, at, RULES_BOMB_RADIUS));
	AssertTrue("too far to talk", !Rules_InZone(pos, at, RULES_TALK_RADIUS));
	pos[2] = 150.0;
	AssertTrue("the floor above", !Rules_InZone(pos, at, RULES_BOMB_RADIUS));
	pos[2] = -150.0;
	AssertTrue("the floor below", !Rules_InZone(pos, at, RULES_BOMB_RADIUS));
}

void Test_Text()
{
	AssertEq("empty", Rules_Percent(0.0, 15.0), 0);
	AssertEq("a third", Rules_Percent(5.0, 15.0), 33);
	AssertEq("almost full", Rules_Percent(14.99, 15.0), 99);
	AssertEq("full", Rules_Percent(15.0, 15.0), 100);
	AssertEq("no goal", Rules_Percent(5.0, 0.0), 0);
	char clock[16];
	Rules_Clock(307, clock, sizeof(clock));
	AssertTrue("5:07", StrEqual(clock, "5:07"));
	Rules_Clock(-3, clock, sizeof(clock));
	AssertTrue("0:00", StrEqual(clock, "0:00"));
}

void Test_Where()
{
	AssertTrue("koth", Rules_MapOk("koth_harvest_final"));
	AssertTrue("payload", Rules_MapOk("pl_upward"));
	AssertTrue("payload race", Rules_MapOk("PLR_hightower"));
	AssertTrue("no mvm", !Rules_MapOk("mvm_decoy"));
	AssertTrue("no arena", !Rules_MapOk("arena_lumberyard"));
	AssertTrue("no trade", !Rules_MapOk("trade_plaza"));
	AssertTrue("no mode", Rules_ModeOk(""));
	AssertTrue("halloween", Rules_ModeOk("halloween"));
	AssertTrue("no dodgeball", !Rules_ModeOk("dodgeball"));
}

void Test_Players()
{
	AssertTrue("two on two", Rules_EnoughPlayers(2, 2, 4));
	AssertTrue("too few", !Rules_EnoughPlayers(2, 1, 4));
	AssertTrue("nobody to race against", !Rules_EnoughPlayers(6, 0, 4));
	AssertTrue("uneven is fine", Rules_EnoughPlayers(1, 3, 4));
}

void Test_Paid()
{
	AssertTrue("helped and won", Rules_Paid(RULES_HELP_TICKS, 0, 0));
	AssertTrue("hardly helped", !Rules_Paid(RULES_HELP_TICKS - 1, 0, 0));
	AssertTrue("the other team", !Rules_Paid(40, 1, 0));
	AssertTrue("nobody won", !Rules_Paid(40, 0, -1));
	AssertTrue("a spectator when nobody won", !Rules_Paid(40, -1, -1));
}

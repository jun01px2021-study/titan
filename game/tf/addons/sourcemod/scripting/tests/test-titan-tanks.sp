// Tests of the rules of tank battles (titan-tanks/rules-pure.sp, titantf/titan#159). Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-tanks/rules-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-tanks",
	author = "Titan",
	description = "SourceMod tests of titan-tanks/rules-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-tanks");
	Tests_Run("Command words", Test_Parse);
	Tests_Run("Maps and modes", Test_Where);
	Tests_Run("Who gets a wreck", Test_Wreck);
	Tests_Run("Who wins", Test_Winner);
	Tests_Run("Loading", Test_Loading);
	Tests_Run("Tracks", Test_Tracks);
	Tests_Run("Place of the body", Test_Body);
	Tests_Run("Health after getting out", Test_Health);
	Tests_End();
}

void Test_Parse()
{
	AssertTrue("start", Rules_ParseWord("Start") == TanksWord_Start);
	AssertTrue("stop", Rules_ParseWord("stop") == TanksWord_Stop);
	AssertTrue("status", Rules_ParseWord("status") == TanksWord_Status);
	AssertTrue("empty", Rules_ParseWord("") == TanksWord_Status);
	AssertTrue("unknown", Rules_ParseWord("started") == TanksWord_Status);
}

void Test_Where()
{
	AssertTrue("koth", Rules_MapOk("koth_viaduct"));
	AssertTrue("cp", Rules_MapOk("CP_Badlands"));
	AssertTrue("payload race", Rules_MapOk("plr_hightower"));
	AssertFalse("mvm", Rules_MapOk("mvm_decoy"));
	AssertFalse("arena", Rules_MapOk("arena_well"));
	AssertFalse("prefix only at the start", Rules_MapOk("dm_cp_x"));
	AssertFalse("empty", Rules_MapOk(""));
	AssertTrue("no mode", Rules_ModeOk(""));
	AssertTrue("event look", Rules_ModeOk("winter"));
	AssertFalse("dodgeball", Rules_ModeOk("dodgeball"));
}

void Test_Wreck()
{
	AssertEq("RED wrecks BLU", Rules_WreckTeam(3, 2), 2);
	AssertEq("BLU wrecks RED", Rules_WreckTeam(2, 3), 3);
	AssertEq("own team", Rules_WreckTeam(2, 2), 0);
	AssertEq("spectator", Rules_WreckTeam(2, 1), 0);
	AssertEq("victim left his team", Rules_WreckTeam(0, 3), 0);
}

void Test_Winner()
{
	AssertEq("not yet", Rules_Winner(29, 12, 30), 0);
	AssertEq("RED", Rules_Winner(30, 12, 30), 2);
	AssertEq("BLU", Rules_Winner(3, 31, 30), 3);
	AssertEq("both in one tick", Rules_Winner(30, 31, 30), 3);
	AssertEq("tie", Rules_Winner(30, 30, 30), 2);
	AssertEq("no limit", Rules_Winner(500, 2, 0), 0);
}

void Test_Loading()
{
	AssertEq("ready", Rules_SecondsLeft(10.0, 10.0), 0);
	AssertEq("long ready", Rules_SecondsLeft(10.0, 3.0), 0);
	AssertEq("rounded up", Rules_SecondsLeft(10.0, 12.5), 3);
	AssertEq("last moment", Rules_SecondsLeft(10.0, 10.25), 1);
}

void Test_Tracks()
{
	AssertTrue("standing", Rules_TrackRate(0.0, 0.5) == 0.0);
	AssertTrue("forward", Rules_TrackRate(40.0, 0.5) == 1.0);
	AssertTrue("backward", Rules_TrackRate(-40.0, 0.5) == 1.0);
	AssertTrue("never faster than this", Rules_TrackRate(9000.0, 0.5) == RULES_TRACK_RATE_MAX);
	AssertTrue("no scale", Rules_TrackRate(40.0, 0.0) == 0.0);
}

void Test_Body()
{
	float at[3];
	float mins[3] = { -100.0, -60.0, 10.0 };
	float maxs[3] = { 140.0, 60.0, 190.0 };
	AssertTrue("fits", Rules_PlaceBody(mins, maxs, 0.5, at));
	AssertTrue("centred along", at[0] == -10.0);
	AssertTrue("centred across", at[1] == 0.0);
	AssertTrue("on the feet", at[2] == -RULES_BODY_MIDDLE - 5.0);
	AssertFalse("no size", Rules_PlaceBody(mins, mins, 0.5, at));
}

void Test_Health()
{
	AssertEq("Heavy", Rules_ClassHealth(6), 300);
	AssertEq("unknown class", Rules_ClassHealth(99), 125);
	AssertEq("whole", Rules_HealthAfter(600, 600, 200), 200);
	AssertEq("half", Rules_HealthAfter(300, 600, 200), 100);
	AssertEq("nearly a wreck", Rules_HealthAfter(1, 600, 125), 1);
	AssertEq("more than full", Rules_HealthAfter(900, 600, 175), 175);
}

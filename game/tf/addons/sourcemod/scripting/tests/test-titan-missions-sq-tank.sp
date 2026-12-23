// Tests of the rogue Tank side quest's rules (titan-missions/sidequest-tank-rules.sp,
// #1182): its health, the route it may take, its speed, where it is on its
// route, how it turns, how its tracks are held to its body (#1671) and how fast
// they turn, a hit, its hit box, who is in its way and the result.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <titan/common/number>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-tank-rules.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions rogue Tank side quest",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-tank-rules.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sq-tank");
	Tests_Run("SideQuestTank_Health", Test_Health);
	Tests_Run("SideQuestTank_SpawnLine", Test_SpawnLine);
	Tests_Run("SideQuestTank_RouteFits", Test_RouteFits);
	Tests_Run("SideQuestTank_DriveLength", Test_DriveLength);
	Tests_Run("SideQuestTank_Speed", Test_Speed);
	Tests_Run("SideQuestTank_Segment", Test_Segment);
	Tests_Run("SideQuestTank_Turn", Test_Turn);
	Tests_Run("SideQuestTank_Hold", Test_Hold);
	Tests_Run("SideQuestTank_TrackRate", Test_TrackRate);
	Tests_Run("SideQuestTank_Hit", Test_Hit);
	Tests_Run("SideQuestTank_Box", Test_Box);
	Tests_Run("SideQuestTank_InWay", Test_InWay);
	Tests_Run("SideQuestTank_Result", Test_Result);
	Tests_End();
}

void Test_Health()
{
	AssertEq("no defender counted", SideQuestTank_Health(0), 4000);
	AssertEq("one defender", SideQuestTank_Health(1), 4000);
	AssertEq("three defenders", SideQuestTank_Health(3), 7000);
	AssertEq("six defenders", SideQuestTank_Health(6), 11500);
	AssertEq("capped", SideQuestTank_Health(10), 12000);
}

void Test_SpawnLine()
{
	char line[96];
	SideQuestTank_SpawnLine(11500, "", "", line, sizeof(line));
	AssertStrEq("its health", line, "Rogue Tank incoming: 11,500 health");
	SideQuestTank_SpawnLine(4000, "<", ">", line, sizeof(line));
	AssertStrEq("the colour ends before the number", line, "<Rogue Tank incoming>: 4,000 health");
}

void Test_RouteFits()
{
	AssertFalse("too short", SideQuestTank_RouteFits(1199.0));
	AssertTrue("shortest", SideQuestTank_RouteFits(1200.0));
	AssertTrue("longest", SideQuestTank_RouteFits(4500.0));
	AssertFalse("too long", SideQuestTank_RouteFits(4501.0));
}

void Test_DriveLength()
{
	AssertEq("stops short of the cache", RoundToNearest(SideQuestTank_DriveLength(2000.0)), 1850);
	AssertEq("never below 0", RoundToNearest(SideQuestTank_DriveLength(100.0)), 0);
}

void Test_Speed()
{
	AssertEq("slowest", RoundToNearest(SideQuestTank_Speed(1850.0, 90)), 30);
	AssertEq("fits the clock", RoundToNearest(SideQuestTank_Speed(3000.0, 60)), 67);
	AssertEq("fastest", RoundToNearest(SideQuestTank_Speed(4350.0, 60)), 90);
	AssertEq("no clock", RoundToNearest(SideQuestTank_Speed(1000.0, 0)), 90);
}

void Test_Segment()
{
	float lengths[3] = { 100.0, 200.0, 100.0 };
	float along;
	AssertEq("first half way", SideQuestTank_Segment(lengths, 3, 50.0, along), 0);
	AssertEq("first half way, along", RoundToNearest(along * 100.0), 50);
	AssertEq("end of the first", SideQuestTank_Segment(lengths, 3, 100.0, along), 0);
	AssertEq("end of the first, along", RoundToNearest(along * 100.0), 100);
	AssertEq("second", SideQuestTank_Segment(lengths, 3, 150.0, along), 1);
	AssertEq("second, along", RoundToNearest(along * 100.0), 25);
	AssertEq("at the end", SideQuestTank_Segment(lengths, 3, 400.0, along), 2);
	AssertEq("at the end, along", RoundToNearest(along * 100.0), 100);
	AssertEq("past the end", SideQuestTank_Segment(lengths, 3, 999.0, along), 2);
	AssertEq("past the end, along", RoundToNearest(along * 100.0), 100);
	AssertEq("before the start", SideQuestTank_Segment(lengths, 3, -5.0, along), 0);
	AssertEq("before the start, along", RoundToNearest(along * 100.0), 0);
	AssertEq("no segments", SideQuestTank_Segment(lengths, 0, 50.0, along), 0);
	float flat[2] = { 0.0, 100.0 };
	AssertEq("zero length first", SideQuestTank_Segment(flat, 2, 0.0, along), 0);
	AssertEq("zero length first, along", RoundToNearest(along * 100.0), 100);
}

void Test_Turn()
{
	AssertEq("left, capped", RoundToNearest(SideQuestTank_Turn(0.0, 90.0, 9.0)), 9);
	AssertEq("right, capped", RoundToNearest(SideQuestTank_Turn(0.0, -90.0, 9.0)), -9);
	AssertEq("close enough", RoundToNearest(SideQuestTank_Turn(10.0, 12.0, 9.0)), 12);
	AssertEq("short way over 180", RoundToNearest(SideQuestTank_Turn(170.0, -170.0, 9.0)), 179);
	AssertEq("wraps past 180", RoundToNearest(SideQuestTank_Turn(175.0, -175.0, 15.0)), -175);
	AssertEq("short way under -180", RoundToNearest(SideQuestTank_Turn(-170.0, 170.0, 9.0)), -179);
}

/** A real prop, spawned as the Tank's parts are; -1 when it could not be made. */
int Tank_Part(const char[] model)
{
	PrecacheModel(model, true);
	int prop = CreateEntityByName("prop_dynamic_override");
	if (prop <= MaxClients)
	{
		return -1;
	}
	DispatchKeyValue(prop, "model", model);
	DispatchKeyValue(prop, "solid", "0");
	DispatchSpawn(prop);
	return prop;
}

void Test_Hold()
{
	int tank = Tank_Part("models/bots/boss_bot/boss_tank.mdl");
	int track = Tank_Part("models/bots/boss_bot/tank_track_L.mdl");
	AssertTrue("body made", tank != -1);
	AssertTrue("track made", track != -1);
	// #1671: parented and bone merged only, it keeps the prop's own move type and players' PCs merge nothing.
	SetVariantString("!activator");
	AcceptEntityInput(track, "SetParent", tank, track);
	SetEntProp(track, Prop_Send, "m_fEffects", SQ_TANK_MERGE);
	bool loose = SideQuestTank_Held(tank, track);
	SideQuestTank_Hold(tank, track);
	bool held = SideQuestTank_Held(tank, track);
	int parent = GetEntPropEnt(track, Prop_Send, "moveparent");
	MoveType move = GetEntityMoveType(track);
	int sequence = GetEntProp(track, Prop_Send, "m_nSequence");
	float rate = GetEntPropFloat(track, Prop_Send, "m_flPlaybackRate");
	float at[3];
	GetEntPropVector(track, Prop_Send, "m_vecOrigin", at);
	RemoveEntity(track);
	RemoveEntity(tank);
	AssertFalse("parented only: loose", loose);
	AssertTrue("held", held);
	AssertEq("on the body", parent, tank);
	AssertEq("no movement of its own", view_as<int>(move), view_as<int>(MOVETYPE_NONE));
	AssertTrue("its turning sequence", sequence > 0);
	AssertEq("stands still at first", RoundToNearest(rate * 100.0), 0);
	AssertEq("at the body's origin", RoundToNearest(GetVectorLength(at)), 0);
}

void Test_TrackRate()
{
	AssertEq("standing", RoundToNearest(SideQuestTank_TrackRate(0.0, 0.0, 1.0, true) * 100.0), 0);
	AssertEq("a wave Tank's speed", RoundToNearest(SideQuestTank_TrackRate(80.0, 0.0, 1.0, true) * 100.0), 100);
	AssertEq("half of it", RoundToNearest(SideQuestTank_TrackRate(40.0, 0.0, 1.0, false) * 100.0), 50);
	AssertEq("a small Tank's turn faster", RoundToNearest(SideQuestTank_TrackRate(48.0, 0.0, 0.6, false) * 100.0), 100);
	AssertEq("bend to the left: left", RoundToNearest(SideQuestTank_TrackRate(80.0, 45.0, 1.0, true) * 100.0), 45);
	AssertEq("bend to the left: right", RoundToNearest(SideQuestTank_TrackRate(80.0, 45.0, 1.0, false) * 100.0), 155);
	AssertEq("bend to the right: left", RoundToNearest(SideQuestTank_TrackRate(80.0, -45.0, 1.0, true) * 100.0), 155);
	AssertEq("bend to the right: right", RoundToNearest(SideQuestTank_TrackRate(80.0, -45.0, 1.0, false) * 100.0), 45);
}

void Test_Hit()
{
	AssertEq("rounded up", SideQuestTank_Hit(100, 30.2), 69);
	AssertEq("no damage", SideQuestTank_Hit(100, 0.0), 100);
	AssertEq("negative ignored", SideQuestTank_Hit(100, -5.0), 100);
	AssertEq("never below 0", SideQuestTank_Hit(10, 50.0), 0);
}

void Test_Box()
{
	float mins[3] = { -150.0, -85.0, 0.0 };
	float maxs[3] = { 150.0, 85.0, 160.0 };
	float boxMins[3];
	float boxMaxs[3];
	float half = SideQuestTank_Box(mins, maxs, 0.6, boxMins, boxMaxs);
	AssertEq("half, scaled", RoundToNearest(half * 10.0), 705);
	AssertEq("square x", RoundToNearest(boxMins[0] * 10.0), -705);
	AssertEq("square y", RoundToNearest(boxMaxs[1] * 10.0), 705);
	AssertEq("floor", RoundToNearest(boxMins[2]), 0);
	AssertEq("roof, scaled", RoundToNearest(boxMaxs[2]), 96);
	float none[3];
	half = SideQuestTank_Box(none, none, 0.6, boxMins, boxMaxs);
	AssertEq("no bounds: default half", RoundToNearest(half), 80);
	AssertEq("no bounds: default x", RoundToNearest(boxMins[0]), -80);
	AssertEq("no bounds: default roof", RoundToNearest(boxMaxs[2]), 120);
}

void Test_InWay()
{
	AssertTrue("dead centre", SideQuestTank_InWay(0.0, 0.0, 0.0, 70.0, 96.0));
	AssertTrue("at its side", SideQuestTank_InWay(90.0, 0.0, 0.0, 70.0, 96.0));
	AssertFalse("clear of it", SideQuestTank_InWay(100.0, 0.0, 0.0, 70.0, 96.0));
	AssertFalse("on its roof", SideQuestTank_InWay(0.0, 0.0, 85.0, 70.0, 96.0));
	AssertFalse("far below", SideQuestTank_InWay(0.0, 0.0, -80.0, 70.0, 96.0));
	AssertTrue("just below, at its side", SideQuestTank_InWay(0.0, -93.0, -70.0, 70.0, 96.0));
}

void Test_Result()
{
	AssertEq("destroyed", SideQuestTank_Result(0, false, false), 1);
	AssertEq("destroyed as it arrives", SideQuestTank_Result(0, true, true), 1);
	AssertEq("reached the cache", SideQuestTank_Result(5, true, false), -1);
	AssertEq("out of time", SideQuestTank_Result(5, false, true), -1);
	AssertEq("driving", SideQuestTank_Result(5, false, false), 0);
}

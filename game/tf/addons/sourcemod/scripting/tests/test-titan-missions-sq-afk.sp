// Tests of AFK players in team contracts (titan-missions/sidequest-afk-rules.sp,
// #1957): an AFK player is never picked, a holder who goes AFK hands the role
// over but not right after damage, and a team that is all AFK stops the
// contract. Each case runs for every contract that gives a role.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-rules-race.sp"
#include "../titan-missions/sidequest-rules-duel.sp"
#include "../titan-missions/sidequest-laststand-rules.sp"
#include "../titan-missions/sidequest-afk-rules.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions AFK players",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-afk-rules.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

#define ROLES 6

/** Every contract that gives a player a role. */
static const int g_iRoleKinds[ROLES] = { SQ_KIND_KING, SQ_KIND_TARGET, SQ_KIND_WANTED, SQ_KIND_LASTSTAND, SQ_KIND_SUPPLY, SQ_KIND_HEIST };
static const char g_sRoleNames[ROLES][] = { "King", "target", "wanted", "last stand", "supply carrier", "heist carrier" };

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sq-afk");
	Tests_Run("AFK player never picked", Test_NeverPicked);
	Tests_Run("the holder goes AFK", Test_HandsOver);
	Tests_Run("the holder goes AFK right after damage", Test_HurtKeeps);
	Tests_Run("the whole team is AFK", Test_TeamAfk);
	Tests_Run("SideQuest_RoleRank", Test_Rank);
	Tests_Run("SideQuest_RolePick", Test_Pick);
	Tests_Run("SideQuest_AfkStops (one team, co-op)", Test_Stops);
	Tests_End();
}

/** A team of four: 1 and 3 AFK, 2 playing, 4 quiet (not AFK, no input for a minute). */
static int PickFrom(int holder, bool everyoneAfk, int roll)
{
	int clients[4];
	int ranks[4];
	int count = 0;
	for (int client = 1; client <= 4; client++)
	{
		if (client == holder)
		{
			continue;
		}
		clients[count] = client;
		ranks[count++] = SideQuest_RoleRank(everyoneAfk || client == 1 || client == 3, SideQuest_LastStandIdle(100.0, client == 4 ? 40.0 : 99.0, SQ_ROLE_IDLE));
	}
	return SideQuest_RolePick(clients, ranks, count, roll);
}

void Test_NeverPicked()
{
	for (int role = 0; role < ROLES; role++)
	{
		for (int roll = -8; roll < 8; roll++)
		{
			AssertEq(g_sRoleNames[role], PickFrom(0, false, roll), 2);
		}
	}
	AssertFalse("last stand: AFK is never marked", SideQuest_LastStandPickable(true, SideQuest_RoleRank(true, false) != SQ_ROLE_READY, false));
	AssertFalse("last stand: 30 s without input is still never marked",
		SideQuest_LastStandPickable(true, SideQuest_RoleRank(false, SideQuest_LastStandIdle(100.0, 70.0, SQ_ROLE_IDLE)) != SQ_ROLE_READY, false));
	AssertTrue("last stand: playing", SideQuest_LastStandPickable(true, SideQuest_RoleRank(false, false) != SQ_ROLE_READY, false));
}

void Test_HandsOver()
{
	for (int role = 0; role < ROLES; role++)
	{
		AssertTrue(g_sRoleNames[role], SideQuest_RoleLeaves(true, SideQuest_RoleHurt(100.0, 0.0)));
		AssertTrue(g_sRoleNames[role], SideQuest_RoleLeaves(true, SideQuest_RoleHurt(100.0, 90.0)));
		AssertFalse(g_sRoleNames[role], SideQuest_RoleLeaves(false, false));
		AssertEq(g_sRoleNames[role], PickFrom(3, false, 5), 2);
		AssertEq(g_sRoleNames[role], PickFrom(2, false, 5), 4);
	}
}

void Test_HurtKeeps()
{
	for (int role = 0; role < ROLES; role++)
	{
		AssertFalse(g_sRoleNames[role], SideQuest_RoleLeaves(true, SideQuest_RoleHurt(100.0, 100.0)));
		AssertFalse(g_sRoleNames[role], SideQuest_RoleLeaves(true, SideQuest_RoleHurt(100.0, 90.5)));
	}
	AssertFalse("a time from the last map is no damage", SideQuest_RoleHurt(5.0, 900.0));
}

void Test_TeamAfk()
{
	int active[4] = { 0, 0, 0, 3 };
	int afk[4] = { 0, 0, 2, 1 };
	for (int role = 0; role < ROLES; role++)
	{
		AssertEq(g_sRoleNames[role], PickFrom(0, true, role), 0);
		int mode = SideQuest_PlayMode(g_iRoleKinds[role], true, false);
		AssertEq(g_sRoleNames[role], mode, SQ_MODE_RACE);
		AssertEq(g_sRoleNames[role], SideQuest_AfkStops(mode == SQ_MODE_RACE, mode == SQ_MODE_COOP, SQ_TEAM_BLU, active, afk), SQ_TEAM_RED);
	}
	active[SQ_TEAM_RED] = 1;
	AssertEq("one of them is back", SideQuest_AfkStops(true, false, SQ_TEAM_BLU, active, afk), 0);
	active[SQ_TEAM_RED] = 0;
	afk[SQ_TEAM_RED] = 0;
	AssertEq("an empty team has its own rules", SideQuest_AfkStops(true, false, SQ_TEAM_BLU, active, afk), 0);
}

void Test_Rank()
{
	AssertEq("AFK", SideQuest_RoleRank(true, false), SQ_ROLE_NEVER);
	AssertEq("AFK and no input", SideQuest_RoleRank(true, true), SQ_ROLE_NEVER);
	AssertEq("no input", SideQuest_RoleRank(false, true), SQ_ROLE_QUIET);
	AssertEq("playing", SideQuest_RoleRank(false, false), SQ_ROLE_READY);
}

void Test_Pick()
{
	int clients[3] = { 4, 7, 9 };
	int ready[3] = { SQ_ROLE_READY, SQ_ROLE_READY, SQ_ROLE_READY };
	int quiet[3] = { SQ_ROLE_NEVER, SQ_ROLE_QUIET, SQ_ROLE_QUIET };
	AssertEq("nobody", SideQuest_RolePick(clients, ready, 0, 3), 0);
	AssertEq("first", SideQuest_RolePick(clients, ready, 3, 0), 4);
	AssertEq("last", SideQuest_RolePick(clients, ready, 3, 5), 9);
	AssertEq("quiet when nobody plays", SideQuest_RolePick(clients, quiet, 3, 0), 7);
	AssertEq("quiet, the other one", SideQuest_RolePick(clients, quiet, 3, 1), 9);
}

void Test_Stops()
{
	int active[4] = { 0, 0, 0, 3 };
	int afk[4] = { 0, 0, 2, 0 };
	AssertEq("RED plays alone and is AFK", SideQuest_AfkStops(false, false, SQ_TEAM_RED, active, afk), SQ_TEAM_RED);
	AssertEq("BLU plays alone, RED is AFK", SideQuest_AfkStops(false, false, SQ_TEAM_BLU, active, afk), 0);
	AssertEq("co-op: BLU still plays", SideQuest_AfkStops(false, true, SQ_TEAM_RED, active, afk), 0);
	active[SQ_TEAM_BLU] = 0;
	afk[SQ_TEAM_BLU] = 3;
	AssertEq("co-op: everyone AFK", SideQuest_AfkStops(false, true, SQ_TEAM_RED, active, afk), 1);
	afk[SQ_TEAM_RED] = 0;
	afk[SQ_TEAM_BLU] = 0;
	AssertEq("an empty server", SideQuest_AfkStops(false, true, SQ_TEAM_RED, active, afk), 0);
}

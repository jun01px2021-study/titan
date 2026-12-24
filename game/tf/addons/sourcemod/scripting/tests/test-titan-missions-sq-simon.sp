// Tests of the rules of Titan.TF says (titan-missions/sidequest-simon-rules.sp,
// #1245, #215). Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-simon-rules.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions Titan.TF says",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-simon-rules.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sq-simon");
	Tests_Run("SideQuest_SimonAction", Test_Action);
	Tests_Run("SideQuest_SimonTrap", Test_Trap);
	Tests_Run("SideQuest_SimonMove, a real call", Test_RealCall);
	Tests_Run("SideQuest_SimonMove, a trap", Test_TrapCall);
	Tests_Run("SideQuest_SimonStays", Test_Stays);
	Tests_Run("SideQuest_SimonBreak", Test_Break);
	Tests_Run("SideQuest_SimonResult", Test_Result);
	Tests_Run("SideQuest_SimonCall", Test_Call);
	Tests_End();
}

void Test_Action()
{
	for (int last = 0; last < SQ_SIMON_ACTIONS; last++)
	{
		int seen = 0;
		for (int roll = 0; roll < 30; roll++)
		{
			int action = SideQuest_SimonAction(last, roll);
			AssertTrue("an action", action >= 0 && action < SQ_SIMON_ACTIONS);
			AssertFalse("never the same twice in a row", action == last);
			seen |= 1 << action;
		}
		AssertEq("every other action can come", seen, ((1 << SQ_SIMON_ACTIONS) - 1) & ~(1 << last));
	}
	AssertEq("the first call takes any", SideQuest_SimonAction(SQ_SIMON_NO_ACTION, 6), SQ_SIMON_JUMP);
}

void Test_Trap()
{
	AssertFalse("never the first call", SideQuest_SimonTrap(0, false, 0, 0));
	AssertFalse("never two in a row", SideQuest_SimonTrap(3, true, 1, 0));
	AssertTrue("a low roll", SideQuest_SimonTrap(1, false, 0, SQ_SIMON_TRAP_PERCENT - 1));
	AssertFalse("a high roll", SideQuest_SimonTrap(1, false, 0, SQ_SIMON_TRAP_PERCENT));
	AssertTrue("a game has one at least", SideQuest_SimonTrap(SQ_SIMON_CALLS - 2, false, 0, 99));
	AssertFalse("not forced after one", SideQuest_SimonTrap(SQ_SIMON_CALLS - 2, false, 1, 99));
}

void Test_RealCall()
{
	int none = SideQuest_SimonActions(false, false, false, false);
	int crouch = SideQuest_SimonActions(false, true, false, false);
	int jump = SideQuest_SimonActions(false, false, true, false);
	int melee = SideQuest_SimonActions(false, false, false, true);
	int taunt = SideQuest_SimonActions(true, false, false, false);
	AssertEq("nothing done", SideQuest_SimonMove(SQ_SIMON_JUMP, false, none, none, 1.0), SQ_SIMON_NOTHING);
	AssertEq("a jump", SideQuest_SimonMove(SQ_SIMON_JUMP, false, none, jump, 1.0), SQ_SIMON_FOLLOWED);
	AssertEq("a jump at once", SideQuest_SimonMove(SQ_SIMON_JUMP, false, none, jump, 0.0), SQ_SIMON_FOLLOWED);
	AssertEq("jump held from before", SideQuest_SimonMove(SQ_SIMON_JUMP, false, jump, jump, 1.0), SQ_SIMON_NOTHING);
	AssertEq("crouches already", SideQuest_SimonMove(SQ_SIMON_CROUCH, false, crouch, crouch, 1.0), SQ_SIMON_FOLLOWED);
	AssertEq("melee out already", SideQuest_SimonMove(SQ_SIMON_MELEE, false, melee, melee, 1.0), SQ_SIMON_FOLLOWED);
	AssertEq("a taunt", SideQuest_SimonMove(SQ_SIMON_TAUNT, false, none, taunt, 1.0), SQ_SIMON_FOLLOWED);
	AssertEq("another move is no mistake", SideQuest_SimonMove(SQ_SIMON_TAUNT, false, none, jump | crouch, 1.0), SQ_SIMON_NOTHING);
	AssertEq("a dead player", SideQuest_SimonMove(SQ_SIMON_CROUCH, false, crouch, SQ_SIMON_UNSEEN, 1.0), SQ_SIMON_NOTHING);
}

void Test_TrapCall()
{
	int none = SideQuest_SimonActions(false, false, false, false);
	int crouch = SideQuest_SimonActions(false, true, false, false);
	int jump = SideQuest_SimonActions(false, false, true, false);
	AssertEq("did it", SideQuest_SimonMove(SQ_SIMON_CROUCH, true, none, crouch, 1.0), SQ_SIMON_FOOLED);
	AssertEq("did it as the trap began", SideQuest_SimonMove(SQ_SIMON_CROUCH, true, none, crouch, SQ_SIMON_GRACE - 0.1), SQ_SIMON_NOTHING);
	AssertEq("crouched before it", SideQuest_SimonMove(SQ_SIMON_CROUCH, true, crouch, crouch, 2.0), SQ_SIMON_NOTHING);
	AssertEq("not seen before", SideQuest_SimonMove(SQ_SIMON_CROUCH, true, SQ_SIMON_UNSEEN, crouch, 2.0), SQ_SIMON_NOTHING);
	AssertEq("another move", SideQuest_SimonMove(SQ_SIMON_CROUCH, true, none, jump, 2.0), SQ_SIMON_NOTHING);
}

void Test_Stays()
{
	AssertTrue("a real call, followed", SideQuest_SimonStays(false, true));
	AssertFalse("a real call, missed", SideQuest_SimonStays(false, false));
	AssertTrue("a trap needs nothing", SideQuest_SimonStays(true, false));
}

void Test_Break()
{
	AssertTrue("a taunt gets time to end", SideQuest_SimonBreak(SQ_SIMON_TAUNT) > SideQuest_SimonBreak(SQ_SIMON_JUMP));
	AssertTrue("a break", SideQuest_SimonBreak(SQ_SIMON_MELEE) == SQ_SIMON_BREAK);
}

void Test_Result()
{
	AssertEq("it goes on", SideQuest_SimonResult(3, SQ_SIMON_CALLS - 1, false), 0);
	AssertEq("all calls done", SideQuest_SimonResult(3, SQ_SIMON_CALLS, false), 1);
	AssertEq("one is enough", SideQuest_SimonResult(1, SQ_SIMON_CALLS, false), 1);
	AssertEq("nobody left", SideQuest_SimonResult(0, 2, false), -1);
	AssertEq("nobody left at the end", SideQuest_SimonResult(0, SQ_SIMON_CALLS, true), -1);
	AssertEq("a short clock", SideQuest_SimonResult(2, 3, true), 1);
}

void Test_Call()
{
	char call[64];
	SideQuest_SimonCall(SQ_SIMON_JUMP, false, call, sizeof(call));
	AssertStrEq("a real call", call, "Titan.TF says: jump!");
	SideQuest_SimonCall(SQ_SIMON_JUMP, true, call, sizeof(call));
	AssertStrEq("a trap", call, "Jump!");
	SideQuest_SimonCall(SQ_SIMON_MELEE, false, call, sizeof(call));
	AssertStrEq("the melee weapon", call, "Titan.TF says: pull out your melee weapon!");
}

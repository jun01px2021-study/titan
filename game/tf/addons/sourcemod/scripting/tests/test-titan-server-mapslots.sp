// Tests of titan-server/mapslots-pure.sp (#2585): which outputs of a map send a weapon key, and what they become.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-server/mapslots-pure.sp"

#define SWITCH_MELEE "if(self instanceof CTFPlayer)for(local w=self.FirstMoveChild();w;w=w.NextMovePeer())if(w instanceof CBaseCombatWeapon&&w.GetSlot()==2)self.Weapon_Switch(w)"

public Plugin myinfo =
{
	name = "Titan tests: titan-server map weapon zones",
	author = "Titan",
	description = "SourceMod tests of titan-server/mapslots-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-server-mapslots");
	Tests_Run("MapSlots_Rewrite a zone that forces melee", Test_Melee);
	Tests_Run("MapSlots_Rewrite leaves other outputs", Test_Other);
	Tests_End();
}

void Test_Melee()
{
	char updated[MAPSLOTS_VALUE];
	AssertTrue("commas", MapSlots_Rewrite("Force_Melee,Command,slot3,0,-1", "force_melee", updated, sizeof(updated)));
	AssertStrEq("commas stay", updated, "!activator,RunScriptCode," ... SWITCH_MELEE ... ",0,-1");
	AssertTrue("escapes", MapSlots_Rewrite("cmd\x1BCommand\x1Bslot3\x1B0.5\x1B1", "cmd", updated, sizeof(updated)));
	AssertStrEq("escapes, delay and times stay", updated, "!activator\x1BRunScriptCode\x1B" ... SWITCH_MELEE ... "\x1B0.5\x1B1");
	AssertTrue("the first weapon", MapSlots_Rewrite("cmd,command,SLOT1,0,-1", "cmd", updated, sizeof(updated)));
	AssertTrue("is slot 0", StrContains(updated, "GetSlot()==0)") != -1);
}

void Test_Other()
{
	char updated[MAPSLOTS_VALUE];
	AssertFalse("another command", MapSlots_Rewrite("cmd,Command,taunt,0,-1", "cmd", updated, sizeof(updated)));
	AssertFalse("a longer command", MapSlots_Rewrite("cmd,Command,slot3; taunt,0,-1", "cmd", updated, sizeof(updated)));
	AssertFalse("not a weapon", MapSlots_Rewrite("cmd,Command,slot9,0,-1", "cmd", updated, sizeof(updated)));
	AssertFalse("another input", MapSlots_Rewrite("cmd,Kill,,0,-1", "cmd", updated, sizeof(updated)));
	AssertFalse("a longer name", MapSlots_Rewrite("cmd2,Command,slot3,0,-1", "cmd", updated, sizeof(updated)));
	AssertFalse("no name", MapSlots_Rewrite(",Command,slot3,0,-1", "", updated, sizeof(updated)));
	AssertFalse("only the name", MapSlots_Rewrite("cmd", "cmd", updated, sizeof(updated)));
	AssertFalse("cut short", MapSlots_Rewrite("cmd,Command,slot", "cmd", updated, sizeof(updated)));
}

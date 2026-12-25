// Tests of the tip rotation's rules (titan-chat/tips-pure.sp, #1600, #1815): two of three turns on
// an MvM server are for MvM tips and one of three on an Idle server for tips about that server,
// which tips those are, and when two entries are the same tip.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-chat/tips-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-chat tips",
	author = "Titan",
	description = "SourceMod tests of titan-chat/tips-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-chat-tips");
	Tests_Run("turns", Test_Turns);
	Tests_Run("tags", Test_Tags);
	Tests_Run("the kind of a tip", Test_Kind);
	Tests_Run("the same tip", Test_Same);
	Tests_End();
}

void Test_Turns()
{
	int mvm = 0, idle = 0;
	for (int turn = 0; turn < 30; turn++)
	{
		mvm += TipsPure_MvmTurn(turn) ? 1 : 0;
		idle += TipsPure_IdleTurn(turn) ? 1 : 0;
	}
	AssertTrue("two of three", mvm == 20);
	AssertTrue("the first turn", TipsPure_MvmTurn(0));
	AssertFalse("the third turn", TipsPure_MvmTurn(2));
	AssertTrue("idle: one of three", idle == 10);
	AssertTrue("idle: the first turn", TipsPure_IdleTurn(0));
	AssertFalse("idle: the second turn", TipsPure_IdleTurn(1));
}

void Test_Tags()
{
	char tag[64];
	int pos = 0;
	char entry[] = "{{MVM}}{{cmd:sm_times}}Type `/times`.";
	AssertTrue("first tag", TipsPure_NextTag(entry, pos, tag, sizeof(tag)));
	AssertStrEq("its text", tag, "MVM");
	AssertTrue("second tag", TipsPure_NextTag(entry, pos, tag, sizeof(tag)));
	AssertStrEq("its text", tag, "cmd:sm_times");
	AssertFalse("no third tag", TipsPure_NextTag(entry, pos, tag, sizeof(tag)));
	AssertStrEq("the tip", entry[pos], "Type `/times`.");
}

void Test_Kind()
{
	AssertTrue("MVM", TipsPure_Kind("{{MVM}}A tip") == TIPS_MVM);
	AssertTrue("NORM", TipsPure_Kind("{{NORM}}{{cmd:sm_spot}}A tip") == TIPS_MVM);
	AssertTrue("MA after a condition", TipsPure_Kind("{{cmd:sm_chaos}}{{MA}}A tip") == TIPS_MVM);
	AssertTrue("IDLE", TipsPure_Kind("{{IDLE}}{{open:withdrawals}}A tip") == TIPS_IDLE);
	AssertTrue("not on Idle servers", TipsPure_Kind("{{not:IDLE}}A tip") == TIPS_GENERAL);
	AssertTrue("a condition only", TipsPure_Kind("{{cmd:sm_raids}}A tip") == TIPS_GENERAL);
	AssertTrue("another mode", TipsPure_Kind("{{REG}}{{MINI}}A tip") == TIPS_GENERAL);
	AssertTrue("no tag", TipsPure_Kind("IDLE is fun") == TIPS_GENERAL);
	AssertTrue("a special entry", TipsPure_Kind("%ARCADE%") == TIPS_GENERAL);
}

void Test_Same()
{
	AssertTrue("other tags", TipsPure_Same("{{MA}}Get the launcher", "Get the launcher"));
	AssertFalse("another tip", TipsPure_Same("{{MA}}Get the launcher", "{{MA}}Type `/ma`"));
}

// Tests of the list of missions players switched to (titan-mvm/mission-files-offer-pure.sp, #1690).
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/mission-files-offer-pure.sp"

#define NOW 1800000000

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm mission files",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/mission-files-offer-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-offer");
	Tests_Run("Offer_Parse", Test_Parse);
	Tests_End();
}

static bool Parse(int at, const char[] rest, char[] mission, int maxlen)
{
	char line[128];
	int read;
	FormatEx(line, sizeof(line), "%d%s", at, rest);
	return Offer_Parse(line, NOW, read, mission, maxlen) && read == at;
}

void Test_Parse()
{
	char mission[64];
	AssertTrue("a switch just now", Parse(NOW, " mvm_a_adv_b\n", mission, sizeof(mission)));
	AssertStrEq("its mission", mission, "mvm_a_adv_b");
	AssertTrue("a second short of the limit", Parse(NOW - OFFER_DAYS * 86400 + 1, " mvm_a", mission, sizeof(mission)));
	AssertFalse("too old", Parse(NOW - OFFER_DAYS * 86400, " mvm_a", mission, sizeof(mission)));
	AssertFalse("of the future", Parse(NOW + 1, " mvm_a", mission, sizeof(mission)));
	AssertFalse("no mission", Parse(NOW, "", mission, sizeof(mission)));
	AssertFalse("no time", Parse(0, " mvm_a", mission, sizeof(mission)));
}

// Tests of the versions a run was played with (titan-mvm/versions-pure.sp, #1845): the lists of weapon
// stats, one that changes during the run, and the fingerprint of a mission file.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/versions-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm versions",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/versions-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-versions");
	Tests_Run("Versions_Split", Test_Split);
	Tests_Run("Versions_Merge", Test_Merge);
	Tests_Run("Versions_Hash", Test_Hash);
	Tests_End();
}

void Test_Split()
{
	char list[VERSIONS_ENTRY];
	int version;
	AssertTrue("a list", Versions_Split("x1000-mvm:12", list, sizeof(list), version));
	AssertStrEq("its name", list, "x1000-mvm");
	AssertEq("its version", version, 12);
	AssertFalse("no version", Versions_Split("x1000", list, sizeof(list), version));
	AssertFalse("no number", Versions_Split("x1000:new", list, sizeof(list), version));
	AssertFalse("no name", Versions_Split(":3", list, sizeof(list), version));
	AssertFalse("nothing", Versions_Split("", list, sizeof(list), version));
}

void Test_Merge()
{
	char have[256];
	AssertFalse("the start of a run", Versions_Merge(have, sizeof(have), "x1000:3 x1000-mvm:5"));
	AssertStrEq("the start of a run", have, "x1000:3 x1000-mvm:5");
	AssertFalse("the same", Versions_Merge(have, sizeof(have), "x1000:3 x1000-mvm:5"));
	AssertStrEq("the same", have, "x1000:3 x1000-mvm:5");
	AssertTrue("a list changed", Versions_Merge(have, sizeof(have), "x1000:4 x1000-mvm:5"));
	AssertStrEq("both versions", have, "x1000:3 x1000-mvm:5 x1000:4");
	AssertFalse("told once", Versions_Merge(have, sizeof(have), "x1000:4 x1000-mvm:5"));
	AssertFalse("no list", Versions_Merge(have, sizeof(have), ""));
}

/** The known values of FNV-1a. */
void Test_Hash()
{
	int bytes[6] = { 'f', 'o', 'o', 'b', 'a', 'r' };
	AssertEq("nothing", Versions_Hash(VERSIONS_HASH, bytes, 0), 0x811C9DC5);
	AssertEq("foobar", Versions_Hash(VERSIONS_HASH, bytes, 6), 0xBF9CF968);
	int half = Versions_Hash(VERSIONS_HASH, bytes, 3);
	int rest[3] = { 'b', 'a', 'r' };
	AssertEq("in two parts", Versions_Hash(half, rest, 3), 0xBF9CF968);
}

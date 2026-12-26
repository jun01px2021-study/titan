// Tests of the map vote's one copy of the map list per pass (game/server/plugins/umc/include/umc_pass.inc, #2504) in a
// real TF2 server. The console also gets the milliseconds of the old and the new way for a list as long as the live one.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <profiler>

#include "harness.sp"
#include "../../../../../server/plugins/umc/include/umc_pass.inc"

public Plugin myinfo =
{
	name = "Titan tests: one map list per pass in the map vote",
	author = "Titan",
	description = "SourceMod tests of umc/include/umc_pass.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

#define GROUPS 14
#define MAPS 100 // in each group

public void OnPluginStart()
{
	Tests_Begin("umc-pass");
	Tests_Run("a pass gives the same copy", Test_Same);
	Tests_Run("without a pass each copy is new", Test_NoPass);
	Tests_Run("a pass inside a pass", Test_Inside);
	Tests_Run("a list as long as the live one", Test_Time);
	Tests_End();
}

Handle List()
{
	Handle list = CreateKeyValues("umc_mapcycle");
	char name[32];
	for (int g = 0; g < GROUPS; g++)
	{
		FormatEx(name, sizeof(name), "group%d", g);
		KvJumpToKey(list, name, true);
		for (int m = 0; m < MAPS; m++)
		{
			FormatEx(name, sizeof(name), "cp_test_%d_%d", g, m);
			KvJumpToKey(list, name, true);
			KvSetNum(list, "weight", m);
			KvGoBack(list);
		}
		KvRewind(list);
	}
	return list;
}

int Weight(Handle list, const char[] group, const char[] map)
{
	return KvJumpToKey(list, group) && KvJumpToKey(list, map) ? KvGetNum(list, "weight", -1) : -1;
}

void Test_Same()
{
	Handle list = List();
	bool own;
	AssertTrue("the pass opens", UMC_PassOpen(list));
	Handle first = UMC_PassTake(list, own);
	AssertFalse("the pass closes it", own);
	AssertTrue("not the list itself", first != list);
	AssertEq("a map's weight", Weight(first, "group2", "cp_test_2_7"), 7);
	KvSetNum(first, "weight", 99);

	Handle second = UMC_PassTake(list, own);
	AssertTrue("the same copy", second == first);
	AssertEq("it is at its root again", Weight(second, "group13", "cp_test_13_99"), 99);
	AssertEq("the list keeps its own value", Weight(list, "group2", "cp_test_2_7"), 7);
	UMC_PassClose(true);
	CloseHandle(list);
}

void Test_NoPass()
{
	Handle list = List();
	bool own;
	Handle copy = UMC_PassTake(list, own);
	AssertTrue("the caller closes it", own);
	AssertEq("a map's weight", Weight(copy, "group1", "cp_test_1_3"), 3);
	CloseHandle(copy);

	UMC_PassClose(UMC_PassOpen(list));
	copy = UMC_PassTake(list, own);
	AssertTrue("the caller closes it after a pass too", own);
	CloseHandle(copy);
	CloseHandle(list);
}

void Test_Inside()
{
	Handle list = List(), other = List();
	bool own;
	AssertTrue("the outer pass", UMC_PassOpen(list));
	bool inner = UMC_PassOpen(list);
	AssertFalse("the inner one is part of it", inner);
	UMC_PassClose(inner);
	UMC_PassTake(list, own);
	AssertFalse("the outer one is still open", own);

	Handle copy = UMC_PassTake(other, own);
	AssertTrue("another list gets its own copy", own);
	CloseHandle(copy);
	UMC_PassClose(true);
	CloseHandle(list);
	CloseHandle(other);
}

void Test_Time()
{
	Handle list = List(), timer = CreateProfiler();
	bool own;

	StartProfiling(timer);
	for (int i = 0; i < GROUPS * MAPS; i++)
	{
		CloseHandle(UMC_PassTake(list, own));
	}
	StopProfiling(timer);
	float before = GetProfilerTime(timer) * 1000.0;

	StartProfiling(timer);
	bool opened = UMC_PassOpen(list);
	for (int i = 0; i < GROUPS * MAPS; i++)
	{
		UMC_PassTake(list, own);
	}
	UMC_PassClose(opened);
	StopProfiling(timer);
	float after = GetProfilerTime(timer) * 1000.0;

	PrintToServer("%d maps: a copy for each %.1f ms, one copy %.1f ms", GROUPS * MAPS, before, after);
	AssertTrue("one copy takes less than a tenth", after * 10.0 < before);
	CloseHandle(timer);
	CloseHandle(list);
}

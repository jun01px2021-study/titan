// Which mode an active second counts for (titan-players/playtime_pure.sp,
// titantf/titan#779). Part of test-titan-players.sp.

#include "../titan-players/playtime_pure.sp"

void Playtime_RunTests()
{
	Tests_Run("Playtime_ActiveMode", Test_ActiveMode);
	Tests_Run("Playtime_IsOrangeMap", Test_OrangeMap);
}

static void CheckMode(const char[] what, const char[] mode, bool orange, const char[] expected)
{
	char out[32];
	Playtime_ActiveMode(mode, orange, out, sizeof(out));
	AssertStrEq(what, out, expected);
}

void Test_ActiveMode()
{
	CheckMode("MvM", "mvm", false, "mvm");
	CheckMode("Freak Fortress on an orange map", "freakfortress", true, "freakfortress");
	CheckMode("x1000 on an orange map", "x1000", true, "orange");
	CheckMode("x1000 elsewhere", "x1000", false, "x1000");
	CheckMode("Orange server in December", "winter", true, "orange");
	CheckMode("winter map elsewhere", "winter", false, "winter");
	CheckMode("orange map without a mode", "", true, "orange");
	CheckMode("nothing known", "", false, "none");
}

void Test_OrangeMap()
{
	AssertTrue("plain name", Playtime_IsOrangeMap("cp_orange_x3"));
	AssertTrue("workshop name", Playtime_IsOrangeMap("workshop/cp_orange_x3.ugc123"));
	AssertFalse("another map", Playtime_IsOrangeMap("koth_harvest_final"));
	AssertFalse("orange without the prefix", Playtime_IsOrangeMap("pl_orangery"));
}

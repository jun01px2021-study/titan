// When a seasonal page shows in the "Website pages" menu of titan-players
// (pages_pure.sp, titantf/titan#1852). Part of test-titan-players.sp.

#include "../titan-players/pages_pure.sp"

void Pages_RunTests()
{
	Tests_Run("Pages_InSeason", Test_PagesInSeason);
}

void Test_PagesInSeason()
{
	AssertTrue("all year", Pages_InSeason(0, 0, 704));
	AssertTrue("first day", Pages_InSeason(1201, 1225, 1201));
	AssertTrue("last day", Pages_InSeason(1201, 1225, 1225));
	AssertTrue("the day after", !Pages_InSeason(1201, 1225, 1226));
	AssertTrue("before the new year", Pages_InSeason(1201, 123, 1231));
	AssertTrue("after the new year", Pages_InSeason(1201, 123, 101));
	AssertTrue("over", !Pages_InSeason(1201, 123, 124));
	AssertTrue("before it starts", !Pages_InSeason(1201, 123, 1130));
}

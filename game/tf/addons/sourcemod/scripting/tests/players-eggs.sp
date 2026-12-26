// Who hears of a found pet egg (titan-players/eggs_pure.sp, titantf/titan#2001).
// Part of test-titan-players.sp.

#include "../titan-players/eggs_pure.sp"

void Eggs_RunTests()
{
	Tests_Run("Eggs_TellAll", Test_EggsTellAll);
}

void Test_EggsTellAll()
{
	AssertTrue("Legendary", Eggs_TellAll("Legendary"));
	AssertTrue("Mythic", Eggs_TellAll("Mythic"));
	AssertFalse("Epic", Eggs_TellAll("Epic"));
	AssertFalse("Common", Eggs_TellAll("Common"));
	AssertFalse("nothing", Eggs_TellAll(""));
}

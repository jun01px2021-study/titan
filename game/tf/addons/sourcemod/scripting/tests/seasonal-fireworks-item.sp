// The show of a Fireworks Show item (titantf/titan#1979): when it is refused, its
// 60 seconds, the server's wait, and the New Year show it must not run into
// (fireworks_pure.sp, include titan/common/fireworks). Part of
// test-titan-seasonal.sp. Who takes over from it is pinned in
// scripts/game/fireworks-item.test.ts.

#define TEST_LAUNCH    1798000000

void FireworksItem_RunTests()
{
	Tests_Run("Fireworks item: refusals", Test_FireworksItemRefusals);
	Tests_Run("Fireworks item: one reason at a time", Test_FireworksItemOrder);
	Tests_Run("Fireworks item: 60 seconds", Test_FireworksItemLength);
	Tests_Run("Fireworks item: the wait", Test_FireworksItemWait);
	Tests_Run("Fireworks item: New Year", Test_FireworksItemNewYear);
}

static void AssertAnswer(const char[] what, TitanFireworks got, TitanFireworks want)
{
	AssertEq(what, view_as<int>(got), view_as<int>(want));
}

void Test_FireworksItemRefusals()
{
	AssertAnswer("nothing in the way", Fw_ItemCheck(true, false, false, 0, true, 1200, 1800), TitanFireworks_Ready);
	AssertAnswer("the effects are off", Fw_ItemCheck(false, false, false, 0, true, 1200, 1800), TitanFireworks_Off);
	AssertAnswer("New Year", Fw_ItemCheck(true, true, false, 0, true, 1200, 1800), TitanFireworks_NewYear);
	AssertAnswer("another show", Fw_ItemCheck(true, false, true, 0, true, 1200, 1800), TitanFireworks_Running);
	AssertAnswer("the wait", Fw_ItemCheck(true, false, false, 1, true, 1200, 1800), TitanFireworks_Wait);
	AssertAnswer("no open sky", Fw_ItemCheck(true, false, false, 0, false, 1200, 1800), TitanFireworks_NoSky);
	AssertAnswer("room up to the limit", Fw_ItemCheck(true, false, false, 0, true, 1800, 1800), TitanFireworks_Ready);
	AssertAnswer("too many entities", Fw_ItemCheck(true, false, false, 0, true, 1801, 1800), TitanFireworks_Full);
}

/** With more than one in the way the player hears the first of them. */
void Test_FireworksItemOrder()
{
	AssertAnswer("an item's own show, not its wait", Fw_ItemCheck(true, false, true, 1830, true, 1200, 1800), TitanFireworks_Running);
	AssertAnswer("New Year before the show", Fw_ItemCheck(true, true, true, 0, true, 1200, 1800), TitanFireworks_NewYear);
	AssertAnswer("the wait before the sky", Fw_ItemCheck(true, false, false, 60, false, 1900, 1800), TitanFireworks_Wait);
	AssertAnswer("a closed map before a full server", Fw_ItemCheck(true, false, false, 0, false, 1900, 1800), TitanFireworks_NoSky);
	AssertEq("a start is the only 0", view_as<int>(TitanFireworks_Ready), 0);
}

void Test_FireworksItemLength()
{
	AssertEq("one minute", TITAN_FIREWORKS_SECONDS, 60);
	AssertTrue("it opens", NY_StageAt(0, TITAN_FIREWORKS_SECONDS) == NyStage_Opening);
	AssertTrue("goes on", NY_StageAt(NY_OPENING, TITAN_FIREWORKS_SECONDS) == NyStage_Steady);
	AssertTrue("has its finale", NY_StageAt(TITAN_FIREWORKS_SECONDS - NY_FINALE, TITAN_FIREWORKS_SECONDS) == NyStage_Finale);
	AssertTrue("to its last second", NY_StageAt(TITAN_FIREWORKS_SECONDS - 1, TITAN_FIREWORKS_SECONDS) == NyStage_Finale);
	AssertTrue("and is over", NY_StageAt(TITAN_FIREWORKS_SECONDS, TITAN_FIREWORKS_SECONDS) == NyStage_Over);
}

void Test_FireworksItemWait()
{
	int ended = TEST_LAUNCH + TITAN_FIREWORKS_SECONDS;
	int ready = Fw_ItemReadyAt(ended);
	AssertEq("30 minutes", ready - ended, 30 * 60);
	AssertEq("all of it at the end of the show", Fw_ItemWait(ready, ended), TITAN_FIREWORKS_WAIT);
	AssertEq("its last second", Fw_ItemWait(ready, ready - 1), 1);
	AssertEq("over", Fw_ItemWait(ready, ready), 0);
	AssertEq("long over", Fw_ItemWait(ready, ready + 86400), 0);
	AssertEq("none before the first show", Fw_ItemWait(0, TEST_LAUNCH), 0);
	AssertEq("a show cut short waits from there", Fw_ItemWait(Fw_ItemReadyAt(TEST_LAUNCH + 20), ended), TITAN_FIREWORKS_WAIT - 40);
}

void Test_FireworksItemNewYear()
{
	int most = NY_HEADS_UP + TITAN_FIREWORKS_SECONDS;
	AssertFalse("time for a whole show before the countdown", Fw_MeetsNewYear(TEST_LAUNCH, TEST_LAUNCH + most + 1));
	AssertTrue("it would run into it", Fw_MeetsNewYear(TEST_LAUNCH, TEST_LAUNCH + most));
	AssertTrue("the last second before midnight", Fw_MeetsNewYear(TEST_LAUNCH, TEST_LAUNCH + 1));
	AssertFalse("midnight itself is the show's", Fw_MeetsNewYear(TEST_LAUNCH, TEST_LAUNCH));
	AssertFalse("a midnight that has passed", Fw_MeetsNewYear(TEST_LAUNCH, TEST_LAUNCH - 60));
}

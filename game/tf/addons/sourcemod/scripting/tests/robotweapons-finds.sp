// Part of test-titan-robotweapons.sp: weapons found while playing (#1838),
// titan-robotweapons/finds-pure.sp: what counts as play, when the site is
// asked and what each answer does to the time played.

#define FINDS_TEST_DAY 20811

void Tests_Finds()
{
	Tests_Run("what counts as play for a find", Test_FindsPlaying);
	Tests_Run("a find per block of play", Test_FindsBlock);
	Tests_Run("what each answer does", Test_FindsAnswers);
	Tests_Run("no more finds today", Test_FindsCap);
	Tests_Run("Finds_OutcomeOf", Test_FindsWords);
}

void Test_FindsPlaying()
{
	AssertTrue("a player who plays", Finds_IsPlaying(2, true, false, false));
	AssertFalse("spectator", Finds_IsPlaying(1, true, false, false));
	AssertFalse("no team yet", Finds_IsPlaying(0, true, false, false));
	AssertFalse("dead", Finds_IsPlaying(3, false, false, false));
	AssertFalse("AFK", Finds_IsPlaying(3, true, true, false));
	AssertFalse("the server plays for them", Finds_IsPlaying(3, true, false, true));
}

/** Plays `seconds` in steps of 5. True when the site has to be asked at the end. */
static bool Test_FindsPlay(FindTime time, int seconds, int classType, int day = FINDS_TEST_DAY)
{
	bool ask = false;
	for (int played = 0; played < seconds; played += 5)
	{
		ask = Finds_Add(time, 5, classType, day);
	}
	return ask;
}

void Test_FindsBlock()
{
	FindTime time;
	Finds_Reset(time);
	AssertFalse("not before 10 minutes", Test_FindsPlay(time, 595, 3));
	AssertTrue("after 10 minutes", Test_FindsPlay(time, 5, 7));
	AssertEq("the class played most", Finds_Class(time), 3);
	Finds_Asked(time, FINDS_TEST_DAY);
	AssertFalse("one question at a time", Test_FindsPlay(time, 595, 3));
	AssertTrue("the answer got lost: again", Test_FindsPlay(time, 5, 3));
	Finds_Answered(time, FindOutcome_Nothing, 900, 5);
	AssertEq("time played meanwhile counts", time.active, 600);
	AssertEq("the site's block length", time.next, 900);
	AssertEq("a new block has no class yet", Finds_Class(time), 0);
	AssertTrue("the next one", Test_FindsPlay(time, 300, 1));
}

void Test_FindsAnswers()
{
	FindTime time;
	Finds_Reset(time);
	Test_FindsPlay(time, 600, 3);
	Finds_Asked(time, FINDS_TEST_DAY);
	Finds_Answered(time, FindOutcome_Early, 120, -1);
	AssertEq("early: nothing is used up", time.active, 600);
	AssertFalse("not yet", Test_FindsPlay(time, 115, 3));
	AssertTrue("after the wait", Test_FindsPlay(time, 5, 3));

	Finds_Asked(time, FINDS_TEST_DAY);
	Finds_Failed(time);
	AssertEq("no answer: nothing is used up", time.active, 720);
	AssertFalse("not at once", Test_FindsPlay(time, FINDS_RETRY_SECONDS - 5, 3));
	AssertTrue("a minute later", Test_FindsPlay(time, 5, 3));

	Finds_Asked(time, FINDS_TEST_DAY);
	Finds_Answered(time, FindOutcome_Unknown, 600, 5);
	AssertEq("an answer it does not know", time.active, 780);
	Finds_Asked(time, FINDS_TEST_DAY);
	Finds_Answered(time, FindOutcome_Found, 600, 4);
	AssertEq("found: used up", time.active, 0);
	AssertTrue("more finds today", Test_FindsPlay(time, 600, 3));
}

void Test_FindsCap()
{
	FindTime time;
	Finds_Reset(time);
	Test_FindsPlay(time, 600, 3);
	Finds_Asked(time, FINDS_TEST_DAY);
	Finds_Answered(time, FindOutcome_Cap, 600, 0);
	AssertFalse("no more today", Test_FindsPlay(time, 7200, 3));
	AssertEq("and nothing is saved up", time.active, 0);
	AssertFalse("a new day starts a new block", Test_FindsPlay(time, 595, 3, FINDS_TEST_DAY + 1));
	AssertTrue("and asks", Test_FindsPlay(time, 5, 3, FINDS_TEST_DAY + 1));
	Finds_Asked(time, FINDS_TEST_DAY + 1);
	Finds_Answered(time, FindOutcome_Found, 600, 0);
	AssertFalse("the last find of the day", Test_FindsPlay(time, 1200, 3, FINDS_TEST_DAY + 1));

	Finds_Reset(time);
	Test_FindsPlay(time, 600, 3);
	Finds_Asked(time, FINDS_TEST_DAY);
	Test_FindsPlay(time, 5, 3, FINDS_TEST_DAY + 1);
	Finds_Answered(time, FindOutcome_Cap, 600, 0);
	AssertTrue("an answer after midnight does not close the new day", Test_FindsPlay(time, 600, 3, FINDS_TEST_DAY + 1));
}

void Test_FindsWords()
{
	AssertEq("found", Finds_OutcomeOf("found"), FindOutcome_Found);
	AssertEq("nothing", Finds_OutcomeOf("nothing"), FindOutcome_Nothing);
	AssertEq("cap", Finds_OutcomeOf("cap"), FindOutcome_Cap);
	AssertEq("off", Finds_OutcomeOf("off"), FindOutcome_Off);
	AssertEq("early", Finds_OutcomeOf("early"), FindOutcome_Early);
	AssertEq("anything else", Finds_OutcomeOf(""), FindOutcome_Unknown);
	AssertEq("no block length", Finds_Wait(0), FINDS_BLOCK_SECONDS);
	AssertEq("too short", Finds_Wait(1), FINDS_WAIT_MIN);
	AssertEq("too long", Finds_Wait(999999), FINDS_WAIT_MAX);
	AssertEq("a find wears", RobotWeapon_SourceOfName("find"), RobotWeaponSource_Robot);
	AssertEq("so does one from a chest", RobotWeapon_SourceOfName("chest"), RobotWeaponSource_Robot);
}

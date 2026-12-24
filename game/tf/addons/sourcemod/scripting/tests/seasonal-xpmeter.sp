// Tests of the server XP meter (titan-seasonal/xpmeter_pure.sp, #127). Part of
// test-titan-seasonal.sp, which includes it.

void XpMeter_RunTests()
{
	Tests_Run("XP meter seasons", Test_XpMeterSeasons);
	Tests_Run("XP meter rate", Test_XpMeterRate);
	Tests_Run("XP meter goal", Test_XpMeterGoal);
	Tests_Run("XP meter share", Test_XpMeterShare);
	Tests_Run("XP meter on x1 and x1000", Test_XpMeterFollows);
	Tests_Run("XP meter wait", Test_XpMeterWait);
}

static bool XpMeterNear(float got, float expected)
{
	return FloatAbs(got - expected) <= 0.001 * (1.0 + FloatAbs(expected));
}

void Test_XpMeterSeasons()
{
	bool holidays[Holiday_Count];
	AssertFalse("no season", XpMeter_SeasonOn("halloween", holidays));
	AssertTrue("all year", XpMeter_SeasonOn("all", holidays));
	holidays[Holiday_Halloween] = true;
	AssertTrue("Halloween", XpMeter_SeasonOn("halloween", holidays));
	AssertTrue("any case, second word", XpMeter_SeasonOn("christmas  Halloween ", holidays));
	AssertFalse("another season", XpMeter_SeasonOn("christmas birthday", holidays));
	AssertFalse("empty is off", XpMeter_SeasonOn("", holidays));
	AssertFalse("no such season", XpMeter_SeasonOn("hallo", holidays));
}

void Test_XpMeterRate()
{
	AssertTrue("the first sample", XpMeterNear(XpMeter_Rate(0.0, 0.0, 600.0, 2, 1.0), 300.0));
	AssertTrue("then the average", XpMeterNear(XpMeter_Rate(300.0, 1.0, 200.0, 2, 1.0), 200.0));
	AssertTrue("later the last 15 minutes", XpMeterNear(XpMeter_Rate(300.0, 500.0, 0.0, 2, 1.5), 270.0));
	AssertTrue("nobody plays", XpMeterNear(XpMeter_Rate(300.0, 5.0, 100.0, 0, 1.0), 300.0));
	AssertTrue("no time", XpMeterNear(XpMeter_Rate(300.0, 5.0, 100.0, 2, 0.0), 300.0));
}

void Test_XpMeterGoal()
{
	AssertTrue("the least", XpMeterNear(XpMeter_Goal(10000.0, 10.0, 4, 20.0), 10000.0));
	AssertTrue("what they earn", XpMeterNear(XpMeter_Goal(10000.0, 60000.0, 10, 20.0), 12000000.0));
	AssertTrue("0 minutes: fixed", XpMeterNear(XpMeter_Goal(10000.0, 60000.0, 10, 0.0), 10000.0));
}

void Test_XpMeterShare()
{
	AssertTrue("a quarter", XpMeterNear(XpMeter_Add(0.0, 2500.0, 10000.0), 0.25));
	AssertTrue("a bigger goal takes nothing away", XpMeter_Add(0.25, 1.0, 1000000.0) >= 0.25);
	AssertTrue("never over full", XpMeter_Add(0.9, 50000.0, 10000.0) == 1.0);
	AssertTrue("no XP", XpMeter_Add(0.5, 0.0, 10000.0) == 0.5);
	AssertTrue("no goal", XpMeter_Add(0.5, 10.0, 0.0) == 0.5);
	AssertEq("empty", XpMeter_Percent(0.0), 0);
	AssertEq("nearly full is not full", XpMeter_Percent(0.9999), 99);
	AssertEq("full", XpMeter_Percent(1.0), 100);
}

/** Ticks of 10 s until 10 players who earn `xp` a minute each fill the meter. */
static int XpMeterTicks(float xp)
{
	float minutes = 10.0 / 60.0;
	float rate, seen, share;
	int ticks = 0;
	while (share < 1.0 && ticks < 1000)
	{
		float earned = xp * 10.0 * minutes;
		rate = XpMeter_Rate(rate, seen, earned, 10, minutes);
		seen += minutes;
		share = XpMeter_Add(share, earned, XpMeter_Goal(10000.0, rate, 10, 20.0));
		ticks++;
	}
	return ticks;
}

void Test_XpMeterFollows()
{
	int normal = XpMeterTicks(100.0);
	int fast = XpMeterTicks(100000.0);
	AssertTrue("x1: about 20 minutes", normal >= 119 && normal <= 122);
	AssertTrue("x1000: the same", fast >= 119 && fast <= 122);
	AssertTrue("a slow server needs longer", XpMeterTicks(25.0) >= 239);
}

void Test_XpMeterWait()
{
	AssertEq("no wheel yet", XpMeter_WaitLeft(0, 5000, 15), 0);
	AssertEq("right after one", XpMeter_WaitLeft(5000, 5000, 15), 900);
	AssertEq("a second early", XpMeter_WaitLeft(5000, 5899, 15), 1);
	AssertEq("time is up", XpMeter_WaitLeft(5000, 5900, 15), 0);
	AssertEq("never under 15 minutes", XpMeter_WaitLeft(5000, 5000, 1), 900);
	AssertEq("a longer wait", XpMeter_WaitLeft(5000, 5000, 30), 1800);
}

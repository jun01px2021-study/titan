// The firework shows of titan-seasonal (titantf/titan#1540): the New Year's and
// the MvM victory's (newyear_show_pure.sp, fireworks_pure.sp, #1524). Part of
// test-titan-seasonal.sp. Whole shows are played in seasonal-fireworks-show.sp.

#define TEST_WIN       1798000000

void Fireworks_RunTests()
{
	Tests_Run("Fireworks stages", Test_FireworksStages);
	Tests_Run("Fireworks budget", Test_FireworksBudget);
	Tests_Run("Fireworks flares", Test_FireworksFlares);
	Tests_Run("Fireworks effects", Test_FireworksEffects);
	Tests_Run("Fireworks sounds", Test_FireworksSounds);
	Tests_Run("Fireworks ledger", Test_FireworksLedger);
	Tests_Run("Fireworks plan", Test_FireworksPlan);
	Tests_Run("Fireworks start and end told once", Test_FireworksNews);
	Tests_Run("Fireworks places", Test_FireworksPlaces);
	Tests_Run("Fireworks viewers", Test_FireworksViewers);
	Tests_Run("Fireworks without an empty gap: New Year", Test_FireworksNewYear);
	Tests_Run("Fireworks without an empty gap: MvM", Test_FireworksMvm);
	Tests_Run("Fireworks: an empty gap is found", Test_FireworksGapFound);
	FireworksSky_RunTests();
	Tests_Run("Victory fireworks steps", Test_VictorySteps);
	Tests_Run("Victory fireworks end", Test_VictoryEnd);
}

static void AssertStage(const char[] what, NyStage got, NyStage want)
{
	AssertEq(what, view_as<int>(got), view_as<int>(want));
}

static void AssertStep(const char[] what, FwStep got, FwStep want)
{
	AssertEq(what, view_as<int>(got), view_as<int>(want));
}

void Test_FireworksStages()
{
	AssertStage("on the stroke", NY_StageAt(0, 60), NyStage_Opening);
	AssertStage("the opening's last second", NY_StageAt(NY_OPENING - 1, 60), NyStage_Opening);
	AssertStage("the middle", NY_StageAt(NY_OPENING, 60), NyStage_Steady);
	AssertStage("before the finale", NY_StageAt(59 - NY_FINALE, 60), NyStage_Steady);
	AssertStage("the finale", NY_StageAt(60 - NY_FINALE, 60), NyStage_Finale);
	AssertStage("its last second", NY_StageAt(59, 60), NyStage_Finale);
	AssertStage("over", NY_StageAt(60, 60), NyStage_Over);
	AssertStage("no show", NY_StageAt(5, 0), NyStage_Over);
	AssertTrue("a victory has room for every stage", VICTORY_SECONDS > NY_OPENING + NY_FINALE);
	// How much of the budget each fills.
	AssertEq("the opening is full", NY_StageBudget(1000, NyStage_Opening), 1000);
	AssertEq("the middle is steady", NY_StageBudget(1000, NyStage_Steady), 750);
	AssertEq("the finale takes it all", NY_StageBudget(1000, NyStage_Finale), 1000);
	AssertEq("light after a victory", NY_StageBudget(1000, NyStage_Light), 500);
	AssertEq("nothing after it", NY_StageBudget(1000, NyStage_Over), 0);
	// The countdown's small bursts.
	AssertEq("eleven: none yet", NY_CountBursts(NY_COUNT + 1), 0);
	AssertEq("ten", NY_CountBursts(10), 1);
	AssertEq("five", NY_CountBursts(5), 2);
	AssertEq("one", NY_CountBursts(1), 4);
	AssertEq("nought is the show's", NY_CountBursts(0), 0);
	for (int left = NY_COUNT; left > 1; left--)
	{
		AssertTrue("grows with the count", NY_CountBursts(left - 1) >= NY_CountBursts(left));
	}
}

void Test_FireworksBudget()
{
	AssertEq("the New Year", NY_Budget(NyShow_Full, 1.0), 2500);
	AssertEq("a mission won is as full", NY_Budget(NyShow_Victory, 1.0), NY_Budget(NyShow_Full, 1.0));
	AssertEq("less while a wave runs", NY_Budget(NyShow_Mvm, 1.0), NY_BUDGET_MVM);
	AssertEq("half the intensity", NY_Budget(NyShow_Full, 0.5), 1250);
	AssertEq("intensity 0 is no effects", NY_Budget(NyShow_Full, 0.0), 0);
	AssertEq("nor after a victory", NY_Budget(NyShow_Victory, 0.0), 0);
	AssertEq("never past twice", NY_Budget(NyShow_Full, 50.0), 2 * NY_BUDGET);
}

void Test_FireworksFlares()
{
	AssertEq("a low burst", NY_Flight(100.0), NY_FLIGHT_MIN);
	AssertEq("the whole climb", NY_Flight(NY_FLARE_CLIMB), 5);
	AssertEq("never longer", NY_Flight(9000.0), NY_FLIGHT_MAX);
	for (float climb = 200.0; climb <= NY_FLARE_CLIMB; climb += 100.0)
	{
		int ticks = NY_Flight(climb);
		AssertTrue("no faster than the game allows", climb * float(NY_TICKS) / float(ticks) <= NY_FLARE_SPEED);
		AssertTrue("gone within two seconds", NY_TrailLife(ticks) < 2.0);
	}
	AssertEq("its trail", NY_TrailWeight(4), 156);
	for (NyShow show = NyShow_Full; show <= NyShow_Victory; show++)
	{
		int up = NY_PlanShells(show, NyStage_Finale) * NY_FLIGHT_MAX / (10 * NY_TICKS) + 1;
		AssertTrue("enough flares for every shell", up < NY_FLARES);
	}
	AssertEq("behind the plan, but not for ever", NY_Owed(5, 9, NyStage_Finale), NY_OWED_MOST);
	AssertEq("ahead of it", NY_Owed(-3, 1, NyStage_Finale), -2);
	AssertEq("not into the light part", NY_Owed(-3, 1, NyStage_Light), 1);
}

void Test_FireworksEffects()
{
	char name[64];
	for (int fx = 0; fx < NY_FX; fx++)
	{
		NY_FxName(fx, name, sizeof(name));
		AssertFalse("no looping effect", StrContains(name, "teamcolor") != -1);
		AssertTrue("ends by itself", NY_FxLife(fx) > 0.0 && NY_FxLife(fx) <= NY_FX_LIFE_MAX);
		AssertTrue("fits the lightest show", NY_FxWeight(fx) > 0 && NY_FxWeight(fx) <= NY_StageBudget(NY_BUDGET_MVM, NyStage_Light));
	}
	for (int kind = NY_KIND_BIG; kind <= NY_KIND_RAIN; kind++)
	{
		for (int roll = 0; roll < 12; roll++)
		{
			int fx = NY_PickFx(kind, NY_BUDGET, roll);
			AssertTrue("every kind has effects", fx != -1);
			AssertEq("and only its own", NY_FxKind(fx), kind);
		}
		AssertEq("no room, no effect", NY_PickFx(kind, 0, 3), -1);
	}
	int fits = NY_PickFx(NY_KIND_BIG, 95, 7);
	AssertTrue("one that fits the room left", fits != -1 && NY_FxWeight(fits) <= 95);
	AssertTrue("sparks at a tenth of the intensity", NY_PickFx(NY_KIND_SPARK, NY_Budget(NyShow_Mvm, 0.1), 0) != -1);
	// What a player gets, by the room they have.
	AssertEq("a big one with room", NY_FxKind(NY_PickBurst(NY_KIND_OLD, 0, 1000, 900, 3)), NY_KIND_OLD);
	AssertEq("a spark without", NY_FxKind(NY_PickBurst(NY_KIND_OLD, 790, 1000, 900, 3)), NY_KIND_SPARK);
	AssertTrue("another big one that fits", NY_FxKind(NY_PickBurst(NY_KIND_OLD, 760, 1000, 900, 3)) == NY_KIND_BIG);
	AssertTrue("sparks leave the room to the big ones", NY_FxWeight(NY_PickBurst(NY_KIND_SPARK, 350, 1000, 900, 3)) <= NY_FX_SMALL);
	AssertTrue("and tiny ones past half of it", NY_FxWeight(NY_PickBurst(NY_KIND_SPARK, 500, 1000, 900, 3)) <= NY_FX_TINY);
	AssertTrue("a tiny one past the stage's share", NY_FxWeight(NY_PickBurst(NY_KIND_BIG, 900, 1000, 900, 3)) <= NY_FX_TINY);
	AssertEq("none over the budget", NY_PickBurst(NY_KIND_SPARK, 990, 1000, 900, 3), -1);
	AssertEq("confetti", NY_FxKind(NY_PickBurst(NY_KIND_CONFETTI, 0, 1000, 900, 3)), NY_KIND_CONFETTI);
	AssertEq("a little of it", NY_FxKind(NY_PickBurst(NY_KIND_CONFETTI, 700, 1000, 900, 3)), NY_KIND_RAIN);
	AssertEq("never in place of the bursts", NY_PickBurst(NY_KIND_CONFETTI, 800, 1000, 900, 3), -1);
}

void Test_FireworksSounds()
{
	char name[64];
	for (int kind = NY_SOUND_LAUNCH; kind <= NY_SOUND_BOOM; kind++)
	{
		for (int roll = 0; roll < 12; roll++)
		{
			int sound = NY_PickSound(kind, roll);
			NY_SoundName(sound, name, sizeof(name));
			AssertTrue("a stock sound", StrContains(name, ".wav") != -1);
			AssertTrue("that ends", NY_SoundLife(sound) > 0.0 && NY_SoundLife(sound) < 6.0);
		}
	}
	float ends[NY_VOICES_MAX];
	int heard = 0;
	for (int i = 0; i < 40; i++)
	{
		heard += NY_TakeVoice(ends, NY_VOICES_MAX, 100.0, 2.0, NY_Voices(NyShow_Victory, NyStage_Finale)) ? 1 : 0;
	}
	AssertEq("no more than the voices of the show", heard, NY_Voices(NyShow_Victory, NyStage_Finale));
	AssertTrue("and more once they are over", NY_TakeVoice(ends, NY_VOICES_MAX, 102.0, 2.0, 1));
	for (NyShow show = NyShow_Full; show <= NyShow_Victory; show++)
	{
		AssertTrue("room for each", NY_Voices(show, NyStage_Finale) <= NY_VOICES_MAX);
		AssertTrue("under voice chat", NY_Volume(show, NyStage_Finale) <= 0.5);
		AssertTrue("softer in the light part", NY_Volume(show, NyStage_Light) < NY_Volume(show, NyStage_Steady));
		AssertTrue("and fewer", NY_Voices(show, NyStage_Light) < NY_Voices(show, NyStage_Steady));
		AssertTrue("room for each boom", NY_Booms(show, NyStage_Finale) <= NY_BOOMS_MAX);
		AssertTrue("a boom is the loudest", NY_BoomVolume(show, NyStage_Finale) > NY_Volume(show, NyStage_Finale));
		AssertTrue("still under voice chat", NY_BoomVolume(show, NyStage_Finale) <= 0.8);
		AssertTrue("quiet in the light part", NY_BoomVolume(show, NyStage_Light) <= 0.4);
		AssertTrue("and few of them", NY_Booms(show, NyStage_Light) <= 2);
	}
}

void Test_FireworksLedger()
{
	float ends[4];
	int weights[4];
	AssertEq("nothing alive", NY_Alive(ends, 4, 100.0), 0);
	AssertTrue("the first fits", NY_Take(ends, weights, 4, 100.0, 120, 2.0, 250));
	AssertTrue("the second too", NY_Take(ends, weights, 4, 100.0, 100, 4.0, 250));
	AssertFalse("the third is over the budget", NY_Take(ends, weights, 4, 100.0, 32, 5.0, 250));
	AssertEq("two alive", NY_Alive(ends, 4, 101.0), 2);
	AssertEq("their particles", NY_Load(ends, weights, 4, 101.0), 220);
	AssertEq("the first is gone", NY_Load(ends, weights, 4, 102.0), 100);
	AssertTrue("room again", NY_Take(ends, weights, 4, 102.0, 32, 5.0, 250));
	AssertEq("all gone", NY_Alive(ends, 4, 107.0), 0);
	for (int i = 0; i < 4; i++)
	{
		AssertTrue("a slot for each", NY_Take(ends, weights, 4, 200.0, 1, 5.0, 250));
	}
	AssertFalse("no slot left", NY_Take(ends, weights, 4, 200.0, 1, 5.0, 250));
}

void Test_FireworksPlan()
{
	for (int plan = 0; plan <= 200; plan += 5)
	{
		int due = 0;
		for (int tick = 10 * NY_TICKS; tick < 20 * NY_TICKS; tick++)
		{
			int now = NY_Due(plan, tick);
			AssertTrue("evenly spread", now >= plan / (10 * NY_TICKS) && now <= plan / (10 * NY_TICKS) + 1);
			due += now;
		}
		AssertEq("all of it in ten seconds", due, plan);
	}
	for (NyShow show = NyShow_Full; show <= NyShow_Victory; show++)
	{
		AssertTrue("the finale is the biggest", NY_PlanBursts(show, NyStage_Finale) > NY_PlanBursts(show, NyStage_Opening));
		AssertTrue("in shells too", NY_PlanShells(show, NyStage_Finale) > NY_PlanShells(show, NyStage_Opening));
		AssertTrue("and in big ones", NY_PlanHeavy(show, NyStage_Finale) > NY_PlanHeavy(show, NyStage_Opening));
		AssertTrue("the middle never thins out", NY_PlanBursts(show, NyStage_Steady) >= (show == NyShow_Mvm ? 60 : 100));
		AssertTrue("the big ones among them", NY_PlanHeavy(show, NyStage_Steady) * 2 <= NY_PlanBursts(show, NyStage_Steady));
		AssertTrue("light after a victory", NY_PlanBursts(show, NyStage_Light) <= NY_PlanBursts(show, NyStage_Steady) / 2);
		AssertEq("nothing after it", NY_PlanBursts(show, NyStage_Over) + NY_PlanHeavy(show, NyStage_Over) + NY_PlanShells(show, NyStage_Over), 0);
	}
}

/** What TitanSeasonal_OnNewYearShow goes by: one call for a start, one for its end. */
void Test_FireworksNews()
{
	bool told = false;
	AssertFalse("no show yet: nothing to end", NY_IsNews(told, false));
	AssertTrue("it starts", NY_IsNews(told, true));
	AssertFalse("told already", NY_IsNews(told, true));
	AssertTrue("its time is over", NY_IsNews(told, false));
	AssertFalse("the clean-up after it says nothing more", NY_IsNews(told, false));
	AssertTrue("the rest of it on the next map", NY_IsNews(told, true));
}

/** Real shows are for humans alone; bots stand in only in a test on an empty server. */
void Test_FireworksViewers()
{
	AssertTrue("a human", NY_Watches(true, false, true, false, 1));
	AssertTrue("a dead one too", NY_Watches(true, false, false, false, 1));
	AssertTrue("not in Low Performance Mode", !NY_Watches(true, true, true, false, 1));
	AssertTrue("no bot in a real show", !NY_Watches(false, false, true, false, 0));
	AssertTrue("nor in a test with a human on", !NY_Watches(false, false, true, true, 1));
	AssertTrue("a bot in a test on an empty server", NY_Watches(false, false, true, true, 0));
	AssertTrue("a living one", !NY_Watches(false, false, false, true, 0));
}

/** Two bursts in a row are never at the same height, side or distance. */
void Test_FireworksPlaces()
{
	for (int n = 0; n < 30; n++)
	{
		float up[2], aside[2], away[2];
		NY_Aim(n, up[0], aside[0], away[0]);
		NY_Aim(n + 1, up[1], aside[1], away[1]);
		AssertTrue("another height", FloatAbs(up[0] - up[1]) >= 10.0);
		AssertTrue("another side", FloatAbs(aside[0] - aside[1]) >= 15.0);
		AssertTrue("another distance", FloatAbs(away[0] - away[1]) >= 0.2);
		AssertTrue("over the horizon, in view", up[0] >= 8.0 && up[0] <= 50.0 && FloatAbs(aside[0]) <= 60.0);
		AssertTrue("shells burst at other heights", FloatAbs(NY_ShellHeight(n) - NY_ShellHeight(n + 1)) > 0.05);
	}
}

void Test_VictorySteps()
{
	int open = TEST_WIN + VICTORY_SECONDS;
	AssertStep("a win opens", Fw_VictoryStep(TEST_WIN, open, VICTORY_FOREVER), FwStep_Opening);
	AssertStep("the full part's last second", Fw_VictoryStep(open - 1, open, VICTORY_FOREVER), FwStep_Opening);
	AssertStep("light bursts after it", Fw_VictoryStep(open, open, VICTORY_FOREVER), FwStep_Steady);
	AssertStep("hours later", Fw_VictoryStep(TEST_WIN + 6 * 3600, open, VICTORY_FOREVER), FwStep_Steady);
	AssertStep("a short test ends with the full part", Fw_VictoryStep(open, open, open), FwStep_Done);
	AssertStep("a 10 minute test goes on", Fw_VictoryStep(TEST_WIN + 599, open, TEST_WIN + 600), FwStep_Steady);
	AssertStep("and ends", Fw_VictoryStep(TEST_WIN + 600, open, TEST_WIN + 600), FwStep_Done);
}

void Test_VictoryEnd()
{
	AssertTrue("a win settles within the full part", VICTORY_SETTLE < VICTORY_SECONDS);
	AssertTrue("a new setup ends it", Fw_SetupBegan(true, false, true));
	AssertFalse("still the same setup", Fw_SetupBegan(true, true, true));
	AssertFalse("just won: it only watches", Fw_SetupBegan(false, false, true));
	AssertFalse("no setup", Fw_SetupBegan(true, true, false));
	AssertTrue("another mission ends it", Fw_MissionChanged("scripts/population/mvm_decoy.pop", "scripts/population/mvm_decoy_advanced.pop"));
	AssertFalse("the same mission", Fw_MissionChanged("scripts/population/mvm_decoy.pop", "scripts/population/MVM_decoy.pop"));
	AssertFalse("no name yet", Fw_MissionChanged("scripts/population/mvm_decoy.pop", ""));
}

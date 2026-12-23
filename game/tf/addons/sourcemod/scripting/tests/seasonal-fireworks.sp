// The firework shows of titan-seasonal (titantf/titan#1540): the New Year's and
// the MvM victory's (newyear_show_pure.sp, fireworks_pure.sp, #1524). Part of
// test-titan-seasonal.sp. PlayShow plays a whole show for one player from the
// real plan, budget and effects, so an empty gap in the sky, a quiet stretch or
// a budget gone over fails here.

#define TEST_WIN       1798000000
#define TEST_SKY       480     // ticks of a show at most
#define TEST_GAP       4       // ticks without a new burst at most: one second
#define TEST_LEDGER    128

static int s_iRoll;
static int s_iSkyBursts[TEST_SKY];    // new bursts on each tick
static int s_iSkyAlive[TEST_SKY];     // bursts in the sky
static int s_iSkyTicks;
static int s_iStageBursts[4];
static int s_iStageSounds[4];
static int s_iStageTicks[4];
static int s_iMostParticles;
static float s_flFxEnds[TEST_LEDGER];
static int s_iFxWeights[TEST_LEDGER];
static float s_flBurstEnds[TEST_LEDGER];
static float s_flSounds[NY_VOICES_MAX];
static int s_iBangs;
static int s_iShellsUp[TEST_SKY + 8]; // shells that burst on each tick, a bit for each kind

void Fireworks_RunTests()
{
	Tests_Run("Fireworks stages", Test_FireworksStages);
	Tests_Run("Fireworks budget", Test_FireworksBudget);
	Tests_Run("Fireworks effects", Test_FireworksEffects);
	Tests_Run("Fireworks sounds", Test_FireworksSounds);
	Tests_Run("Fireworks ledger", Test_FireworksLedger);
	Tests_Run("Fireworks plan", Test_FireworksPlan);
	Tests_Run("Fireworks start and end told once", Test_FireworksNews);
	Tests_Run("Fireworks places", Test_FireworksPlaces);
	Tests_Run("Fireworks without an empty gap: New Year", Test_FireworksNewYear);
	Tests_Run("Fireworks without an empty gap: MvM", Test_FireworksMvm);
	Tests_Run("Fireworks: an empty gap is found", Test_FireworksGapFound);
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
	AssertEq("the opening is full", NY_StageBudget(1000, NyStage_Opening), 900);
	AssertEq("the middle is steady", NY_StageBudget(1000, NyStage_Steady), 700);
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
	AssertEq("a few players", NY_Budget(8, 0, NyShow_Full, false, 1.0), NY_BUDGET);
	AssertEq("a full server", NY_Budget(32, 0, NyShow_Full, false, 1.0), 400);
	AssertEq("a hundred players", NY_Budget(100, 0, NyShow_Full, false, 1.0), 400);
	AssertTrue("more players, less for each", NY_Budget(24, 0, NyShow_Full, false, 1.0) < NY_Budget(12, 0, NyShow_Full, false, 1.0));
	AssertEq("robots count like players", NY_Budget(6, 18, NyShow_Full, false, 1.0), NY_Budget(24, 0, NyShow_Full, false, 1.0));
	AssertEq("MvM in a quiet moment", NY_Budget(6, 0, NyShow_Mvm, false, 1.0), NY_BUDGET_MVM);
	AssertEq("a mission won", NY_Budget(6, 0, NyShow_Victory, false, 1.0), NY_BUDGET_VICTORY);
	AssertTrue("a victory is under the New Year", NY_BUDGET_VICTORY < NY_BUDGET);
	for (int heads = 0; heads <= 100; heads += 10)
	{
		AssertTrue("MvM is the lightest", NY_Budget(heads, 0, NyShow_Mvm, false, 1.0) < NY_Budget(100, 0, NyShow_Full, false, 1.0));
	}
	AssertEq("less in the snow", NY_Budget(8, 0, NyShow_Full, true, 1.0), 600);
	AssertEq("half the intensity", NY_Budget(8, 0, NyShow_Full, false, 0.5), 500);
	AssertEq("intensity 0 is no effects", NY_Budget(8, 0, NyShow_Full, false, 0.0), 0);
	AssertEq("nor after a victory", NY_Budget(6, 0, NyShow_Victory, false, 0.0), 0);
	AssertEq("never past twice", NY_Budget(8, 0, NyShow_Full, false, 50.0), 2 * NY_BUDGET);
}

void Test_FireworksEffects()
{
	char name[64];
	for (int fx = 0; fx < NY_FX; fx++)
	{
		NY_FxName(fx, name, sizeof(name));
		AssertFalse("no looping effect", StrContains(name, "teamcolor") != -1);
		AssertTrue("ends by itself", NY_FxLife(fx) > 0.0 && NY_FxLife(fx) <= NY_FX_LIFE_MAX);
		AssertTrue("fits a full server's budget", NY_FxWeight(fx) > 0 && NY_FxWeight(fx) <= NY_Budget(100, 0, NyShow_Full, false, 1.0));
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
	AssertTrue("sparks fit the busiest MvM", NY_PickFx(NY_KIND_SPARK, NY_Budget(6, 22, NyShow_Mvm, true, 1.0), 0) != -1);
	// What a player gets, by the room they have.
	AssertEq("a big one with room", NY_FxKind(NY_PickBurst(NY_KIND_OLD, 0, 1000, 900, 3)), NY_KIND_OLD);
	AssertEq("a spark without", NY_FxKind(NY_PickBurst(NY_KIND_OLD, 700, 1000, 900, 3)), NY_KIND_SPARK);
	AssertTrue("a tiny one past the stage's share", NY_FxWeight(NY_PickBurst(NY_KIND_BIG, 900, 1000, 900, 3)) <= NY_FX_TINY);
	AssertEq("none over the budget", NY_PickBurst(NY_KIND_SPARK, 990, 1000, 900, 3), -1);
	AssertEq("confetti", NY_FxKind(NY_PickBurst(NY_KIND_CONFETTI, 0, 1000, 900, 3)), NY_KIND_CONFETTI);
	AssertEq("a little of it", NY_FxKind(NY_PickBurst(NY_KIND_CONFETTI, 700, 1000, 900, 3)), NY_KIND_RAIN);
	AssertEq("never in place of the bursts", NY_PickBurst(NY_KIND_CONFETTI, 800, 1000, 900, 3), -1);
}

void Test_FireworksSounds()
{
	char name[64];
	for (int kind = NY_SOUND_LAUNCH; kind <= NY_SOUND_CRACKLE; kind++)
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
	for (int plan = 0; plan <= 80; plan += 5)
	{
		int due = 0;
		for (int tick = 40; tick < 40 + 10 * NY_TICKS; tick++)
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
		AssertTrue("the middle never thins out", NY_PlanBursts(show, NyStage_Steady) >= 40);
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

static int TestRoll()
{
	s_iRoll = (s_iRoll * 1103515245 + 12345) & 0x7FFFFFFF;
	return (s_iRoll >> 16) % 1000;
}

/** One effect for the player if their budget has room, as NYFx_Burst does. */
static bool PlayFx(int kind, float now, int budget, int share)
{
	int fx = NY_PickBurst(kind, NY_Load(s_flFxEnds, s_iFxWeights, TEST_LEDGER, now), budget, share, TestRoll());
	if (fx == -1 || !NY_Take(s_flFxEnds, s_iFxWeights, TEST_LEDGER, now, NY_FxWeight(fx), NY_FxLife(fx), budget))
	{
		return false;
	}
	int load = NY_Load(s_flFxEnds, s_iFxWeights, TEST_LEDGER, now);
	s_iMostParticles = load > s_iMostParticles ? load : s_iMostParticles;
	for (int i = 0; i < TEST_LEDGER && kind < NY_KIND_CONFETTI; i++)
	{
		if (s_flBurstEnds[i] <= now)
		{
			s_flBurstEnds[i] = now + NY_FxLife(fx);
			break;
		}
	}
	return true;
}

static void PlaySound(int kind, float now, NyShow show, NyStage stage, float delay = 0.0)
{
	int sound = NY_PickSound(kind, TestRoll());
	if (NY_TakeVoice(s_flSounds, NY_VOICES_MAX, now, delay + NY_SoundLife(sound), NY_Voices(show, stage)))
	{
		s_iStageSounds[view_as<int>(stage)]++;
	}
}

/** One burst and its sounds, as NYFx_BurstSounds makes them. */
static bool PlayBurst(int kind, bool shell, float now, int budget, int share, NyShow show, NyStage stage)
{
	if (!PlayFx(kind, now, budget, share))
	{
		return false;
	}
	s_iStageBursts[view_as<int>(stage)]++;
	s_iSkyBursts[s_iSkyTicks]++;
	bool even = ++s_iBangs % 2 == 0;
	if (stage != NyStage_Light || even)
	{
		PlaySound(NY_SOUND_BANG, now, show, stage);
	}
	if (stage != NyStage_Light && even)
	{
		PlaySound(NY_SOUND_CRACKLE, now, show, stage, 0.35);
	}
	else if (stage != NyStage_Light && !shell)
	{
		PlaySound(NY_SOUND_LAUNCH, now, show, stage);
	}
	return true;
}

/** A show of `length` seconds, then `light` seconds of light bursts, for one player who sees everything. */
static void PlayShow(NyShow show, int budget, int length, int light, int seed)
{
	static const int kinds[] = { NY_KIND_OLD, NY_KIND_BIG, NY_KIND_OLD, NY_KIND_MID };
	s_iRoll = seed;
	s_iBangs = 0;
	s_iMostParticles = 0;
	for (int i = 0; i < TEST_LEDGER; i++)
	{
		s_flFxEnds[i] = 0.0;
		s_flBurstEnds[i] = 0.0;
	}
	for (int i = 0; i < NY_VOICES_MAX; i++)
	{
		s_flSounds[i] = 0.0;
	}
	for (int i = 0; i < 4; i++)
	{
		s_iStageBursts[i] = 0;
		s_iStageSounds[i] = 0;
		s_iStageTicks[i] = 0;
	}
	int total = (length + light) * NY_TICKS;
	for (int i = 0; i < sizeof(s_iShellsUp); i++)
	{
		s_iShellsUp[i] = 0;
	}
	int owed = 0;
	int shells = 0;
	int heavies = 0;
	for (s_iSkyTicks = 0; s_iSkyTicks < total; s_iSkyTicks++)
	{
		int tick = s_iSkyTicks;
		int since = tick / NY_TICKS;
		float now = 100.0 + float(tick) / float(NY_TICKS);
		NyStage stage = since < length ? NY_StageAt(since, length) : NyStage_Light;
		int share = NY_StageBudget(budget, stage);
		s_iStageTicks[view_as<int>(stage)]++;
		s_iSkyBursts[tick] = 0;
		owed += NY_Due(NY_PlanBursts(show, stage), tick);
		owed = owed > 4 ? 4 : owed;
		for (int turn = 0; turn < sizeof(kinds); turn++)
		{
			if ((s_iShellsUp[tick] & (1 << turn)) && PlayBurst(kinds[turn], true, now, budget, share, show, stage))
			{
				owed--;
			}
		}
		for (int n = NY_Due(NY_PlanShells(show, stage), tick); n > 0; n--)
		{
			s_iShellsUp[tick + 2 + shells % 3] |= 1 << (shells % sizeof(kinds));
			shells++;
			PlaySound(NY_SOUND_LAUNCH, now, show, stage);
		}
		int kind = NY_KIND_SPARK;
		if (NY_Due(NY_PlanHeavy(show, stage), tick) > 0)
		{
			kind = kinds[++heavies % sizeof(kinds)];
		}
		while (owed > 0 && PlayBurst(kind, false, now, budget, share, show, stage))
		{
			owed--;
			kind = NY_KIND_SPARK;
		}
		if (show != NyShow_Victory && tick % (stage == NyStage_Steady ? 8 : 4) == 0)
		{
			PlayFx(tick % 32 == 0 ? NY_KIND_CONFETTI : NY_KIND_RAIN, now, budget, share);
		}
		s_iSkyAlive[tick] = NY_Alive(s_flBurstEnds, TEST_LEDGER, now);
	}
}

/** The longest run of ticks without a new burst. */
static int LongestGap()
{
	int longest = 0;
	int run = 0;
	for (int tick = 0; tick < s_iSkyTicks; tick++)
	{
		run = s_iSkyBursts[tick] > 0 ? 0 : run + 1;
		longest = run > longest ? run : longest;
	}
	return longest;
}

/** The fewest bursts in the sky at once on the first `ticks` ticks, after the first second. */
static int FewestAlive(int ticks)
{
	int fewest = s_iSkyAlive[NY_TICKS];
	for (int tick = NY_TICKS; tick < ticks; tick++)
	{
		fewest = s_iSkyAlive[tick] < fewest ? s_iSkyAlive[tick] : fewest;
	}
	return fewest;
}

/** `amounts` of a stage, per ten seconds. */
static int PerTen(const int[] amounts, NyStage stage)
{
	int at = view_as<int>(stage);
	return s_iStageTicks[at] == 0 ? 0 : amounts[at] * 10 * NY_TICKS / s_iStageTicks[at];
}

static void AssertShow(const char[] name, NyShow show, int budget, int length, int light, int seed, int alive, int bursts, int sounds)
{
	PlayShow(show, budget, length, light, seed);
	char what[96];
	Format(what, sizeof(what), "%s: no empty gap (%d ticks)", name, LongestGap());
	AssertTrue(what, LongestGap() <= TEST_GAP);
	Format(what, sizeof(what), "%s: several alive at all times (%d)", name, FewestAlive(length * NY_TICKS));
	AssertTrue(what, FewestAlive(length * NY_TICKS) >= alive);
	Format(what, sizeof(what), "%s: never over the budget (%d of %d)", name, s_iMostParticles, budget);
	AssertTrue(what, s_iMostParticles <= budget);
	for (NyStage stage = NyStage_Opening; stage <= NyStage_Finale; stage++)
	{
		Format(what, sizeof(what), "%s: bursts per ten seconds in stage %d (%d)", name, stage, PerTen(s_iStageBursts, stage));
		AssertTrue(what, PerTen(s_iStageBursts, stage) >= bursts);
		Format(what, sizeof(what), "%s: sounds per ten seconds in stage %d (%d)", name, stage, PerTen(s_iStageSounds, stage));
		AssertTrue(what, PerTen(s_iStageSounds, stage) >= sounds);
	}
}

/** Before the staged show (#1540) it was about 50 bursts and 100 sounds per ten seconds on the whole server. */
void Test_FireworksNewYear()
{
	for (int seed = 1; seed <= 3; seed++)
	{
		AssertShow("a few players", NyShow_Full, NY_BUDGET, NY_SHOW_LONGEST, 0, seed, 4, 48, 90);
		AssertTrue("a big finish", PerTen(s_iStageBursts, NyStage_Finale) >= PerTen(s_iStageBursts, NyStage_Opening) + 10);
		AssertShow("a full server", NyShow_Full, NY_Budget(100, 0, NyShow_Full, false, 1.0), NY_SHOW, 0, seed, 4, 45, 90);
		AssertShow("and in the snow", NyShow_Full, NY_Budget(100, 0, NyShow_Full, true, 1.0), NY_SHOW, 0, seed, 3, 40, 90);
	}
}

void Test_FireworksMvm()
{
	for (int seed = 1; seed <= 3; seed++)
	{
		AssertShow("New Year on MvM", NyShow_Mvm, NY_BUDGET_MVM, NY_SHOW, 0, seed, 3, 38, 70);
		AssertShow("among many robots", NyShow_Mvm, NY_Budget(6, 26, NyShow_Mvm, false, 1.0), NY_SHOW, 0, seed, 2, 30, 70);
		AssertShow("a mission won", NyShow_Victory, NY_BUDGET_VICTORY, VICTORY_SECONDS, 60, seed, 3, 40, 55);
		int fewest = FewestAlive(s_iSkyTicks);
		AssertTrue("a light sky after it, never an empty one", fewest >= 1);
		AssertTrue("in the light part too", PerTen(s_iStageBursts, NyStage_Light) >= 18);
		AssertTrue("which leaves the vote its quiet", PerTen(s_iStageSounds, NyStage_Light) <= 20);
	}
}

/** The checks above are worth something: they see a hole in the sky and a stage that stopped. */
void Test_FireworksGapFound()
{
	PlayShow(NyShow_Full, NY_BUDGET, NY_SHOW, 0, 1);
	AssertTrue("the show has none", LongestGap() <= TEST_GAP);
	for (int tick = 100; tick < 100 + 2 * TEST_GAP; tick++)
	{
		s_iSkyBursts[tick] = 0;
	}
	AssertTrue("two seconds without a burst are found", LongestGap() >= 2 * TEST_GAP);
	PlayShow(NyShow_Full, 0, NY_SHOW, 0, 1);
	AssertEq("no budget: nothing goes up", LongestGap(), s_iSkyTicks);
	AssertEq("and the sky is empty", FewestAlive(s_iSkyTicks), 0);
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

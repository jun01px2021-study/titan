// Whole firework shows of titan-seasonal, played for one player from the real
// plan, budget and effects (PlayShow), so an empty gap in the sky, a quiet
// stretch, a budget gone over or a show thinner than the first fireworks fails
// here (titantf/titan#1540, #1768). Part of test-titan-seasonal.sp; the tests are
// run by Fireworks_RunTests in seasonal-fireworks.sp.

#define TEST_SKY       960     // ticks of a show at most
#define TEST_GAP       NY_TICKS // ticks without a new burst at most: one second
#define TEST_LEDGER    128
#define TEST_KINDS     4       // NY_BigKind and NY_IsSkyShell start over after this many

static int s_iRoll;
static int s_iSkyBursts[TEST_SKY];    // new bursts on each tick
static int s_iSkyAlive[TEST_SKY];     // bursts in the sky
static int s_iSkyTicks;
static int s_iStageBursts[4];
static int s_iStageSounds[4];
static int s_iStageTicks[4];
static int s_iMostParticles;
static int s_iTrails;                 // flares the player had room for
static float s_flTrailEnds[NY_TRAILS];
static int s_iStageBig[4];            // big bursts in the sky
static bool s_bBig;                   // the last effect was one
static int s_iSprays;                 // and sparks of the fountains
static float s_flFxEnds[TEST_LEDGER];
static int s_iFxWeights[TEST_LEDGER];
static float s_flBurstEnds[TEST_LEDGER];
static float s_flSounds[NY_VOICES_MAX];
static float s_flBoomEnds[NY_BOOMS_MAX];
static int s_iBangs;
static int s_iShellsUp[TEST_SKY + NY_FLIGHT_MAX + 1]; // shells that burst on each tick, a bit for each kind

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
	s_bBig = NY_FxKind(fx) != NY_KIND_SPARK;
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

/** A boom, or a bang for a player who hears all their booms, as NYFx_Emit does. */
static void PlayBoom(float now, NyShow show, NyStage stage)
{
	if (NY_TakeVoice(s_flBoomEnds, NY_BOOMS_MAX, now, NY_SoundLife(NY_PickSound(NY_SOUND_BOOM, TestRoll())), NY_Booms(show, stage)))
	{
		s_iStageSounds[view_as<int>(stage)]++;
		return;
	}
	PlaySound(NY_SOUND_BANG, now, show, stage);
}

/** A shell's flare, if the player has room for its trail, as Flare_Launch does. */
static void PlayTrail(int ticks, float now, int share)
{
	if (NY_Alive(s_flTrailEnds, NY_TRAILS, now) < NY_TRAILS
		&& NY_Take(s_flFxEnds, s_iFxWeights, TEST_LEDGER, now, NY_TrailWeight(ticks), NY_TrailLife(ticks), share))
	{
		NY_TakeVoice(s_flTrailEnds, NY_TRAILS, now, NY_TrailLife(ticks), NY_TRAILS);
		s_iTrails++;
		int load = NY_Load(s_flFxEnds, s_iFxWeights, TEST_LEDGER, now);
		s_iMostParticles = load > s_iMostParticles ? load : s_iMostParticles;
	}
}

/** One burst and its sounds, as NYFx_BurstSounds and, in the `sky`, Skybox_Burst make them. */
static bool PlayBurst(int kind, bool shell, bool sky, float now, int budget, int share, NyShow show, NyStage stage)
{
	if (!PlayFx(kind, now, budget, share))
	{
		return false;
	}
	s_iStageBursts[view_as<int>(stage)]++;
	s_iSkyBursts[s_iSkyTicks]++;
	s_iStageBig[view_as<int>(stage)] += sky && s_bBig ? 1 : 0;
	bool even = ++s_iBangs % 2 == 0;
	if (sky)
	{
		if (stage != NyStage_Light || even)
		{
			PlayBoom(now, show, stage);
		}
		return true;
	}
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
	s_iRoll = seed;
	s_iBangs = 0;
	s_iMostParticles = 0;
	s_iTrails = 0;
	s_iSprays = 0;
	for (int i = 0; i < TEST_LEDGER; i++)
	{
		s_flFxEnds[i] = 0.0;
		s_flBurstEnds[i] = 0.0;
	}
	for (int i = 0; i < NY_VOICES_MAX; i++)
	{
		s_flSounds[i] = 0.0;
	}
	for (int i = 0; i < NY_TRAILS; i++)
	{
		s_flTrailEnds[i] = 0.0;
	}
	for (int i = 0; i < NY_BOOMS_MAX; i++)
	{
		s_flBoomEnds[i] = 0.0;
	}
	for (int i = 0; i < 4; i++)
	{
		s_iStageBursts[i] = 0;
		s_iStageBig[i] = 0;
		s_iStageSounds[i] = 0;
		s_iStageTicks[i] = 0;
	}
	int total = (length + light) * NY_TICKS;
	for (int i = 0; i < sizeof(s_iShellsUp); i++)
	{
		s_iShellsUp[i] = 0;
	}
	int owed = 0;
	int bigOwed = 0;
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
		owed = NY_Owed(owed, NY_Due(NY_PlanBursts(show, stage), tick), stage);
		bigOwed = NY_Owed(bigOwed, NY_Due(NY_PlanHeavy(show, stage), tick), stage);
		for (int turn = 0; turn < TEST_KINDS; turn++)
		{
			if ((s_iShellsUp[tick] & (1 << turn)) && PlayBurst(NY_BigKind(turn), true, NY_IsSkyShell(turn), now, budget, share, show, stage))
			{
				owed--;
				bigOwed -= NY_IsSkyShell(turn) ? 1 : 0;
			}
		}
		for (int n = NY_Due(NY_PlanShells(show, stage), tick); n > 0; n--)
		{
			int flight = NY_FLIGHT_MIN + shells % (NY_FLIGHT_MAX - NY_FLIGHT_MIN + 1);
			s_iShellsUp[tick + flight] |= 1 << (shells % TEST_KINDS);
			shells++;
			PlayTrail(flight, now, share);
			PlaySound(NY_SOUND_LAUNCH, now, show, stage);
		}
		if (bigOwed > 0)
		{
			bigOwed--;
			owed -= PlayBurst(NY_BigKind(heavies++), false, true, now, budget, share, show, stage) ? 1 : 0;
		}
		while (owed > 0 && PlayBurst(NY_KIND_SPARK, false, false, now, budget, share, show, stage))
		{
			owed--;
		}
		// The fountain near the player sprays, with a pause for its rocket.
		if (stage != NyStage_Light && tick % 32 < NY_FOUNTAIN_ON && tick % 2 == 0
			&& NY_Load(s_flFxEnds, s_iFxWeights, TEST_LEDGER, now) + NY_FX_SMALL <= share * NY_ROOM_FOUNTAIN / 100)
		{
			int spray = NY_PickFx(NY_KIND_SPARK, NY_FX_SMALL, TestRoll());
			s_iSprays += NY_Take(s_flFxEnds, s_iFxWeights, TEST_LEDGER, now, NY_FxWeight(spray), NY_FxLife(spray), budget) ? 1 : 0;
		}
		if (show != NyShow_Victory && tick % (stage == NyStage_Steady ? 16 : 8) == 0)
		{
			PlayFx(tick % 64 == 0 ? NY_KIND_CONFETTI : NY_KIND_RAIN, now, budget, share);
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

/** The first fireworks (#1328) gave 12 to 15 bursts a second and some 2500 particles; so do both shows since #1768. */
void Test_FireworksNewYear()
{
	for (int seed = 1; seed <= 3; seed++)
	{
		AssertShow("New Year in UTC+8", NyShow_Full, NY_BUDGET, NY_SHOW_LONGEST, 0, seed, 8, 105, 60);
		AssertFull("New Year in UTC+8", NY_SHOW_LONGEST);
		AssertShow("New Year", NyShow_Full, NY_BUDGET, NY_SHOW, 0, seed, 8, 105, 60);
		AssertFull("New Year", NY_SHOW);
	}
}

/** The opening and the finale have about 16 bursts a second, the budget is used, and most shells have their trail. */
static void AssertFull(const char[] name, int length)
{
	char what[96];
	Format(what, sizeof(what), "%s: 15 bursts a second in the opening (%d per ten)", name, PerTen(s_iStageBursts, NyStage_Opening));
	AssertTrue(what, PerTen(s_iStageBursts, NyStage_Opening) >= 150);
	Format(what, sizeof(what), "%s: and in the finale (%d per ten)", name, PerTen(s_iStageBursts, NyStage_Finale));
	AssertTrue(what, PerTen(s_iStageBursts, NyStage_Finale) >= 160);
	Format(what, sizeof(what), "%s: near the budget (%d)", name, s_iMostParticles);
	AssertTrue(what, s_iMostParticles >= NY_BUDGET * 9 / 10);
	Format(what, sizeof(what), "%s: a trail a second (%d in %d s)", name, s_iTrails, length);
	AssertTrue(what, s_iTrails >= length);
	for (NyStage stage = NyStage_Opening; stage <= NyStage_Finale; stage++)
	{
		Format(what, sizeof(what), "%s: two big ones a second in the sky in stage %d (%d per ten)", name, stage, PerTen(s_iStageBig, stage));
		AssertTrue(what, PerTen(s_iStageBig, stage) >= (stage == NyStage_Steady ? 20 : 35));
	}
	Format(what, sizeof(what), "%s: a fountain sprays most of the time (%d in %d s)", name, s_iSprays, length);
	AssertTrue(what, s_iSprays >= length);
}

void Test_FireworksMvm()
{
	for (int seed = 1; seed <= 3; seed++)
	{
		AssertShow("New Year in a wave", NyShow_Mvm, NY_BUDGET_MVM, NY_SHOW, 0, seed, 5, 55, 50);
		AssertShow("a mission won", NyShow_Victory, NY_BUDGET, VICTORY_SECONDS, 60, seed, 8, 105, 50);
		AssertFull("a mission won", VICTORY_SECONDS);
		int fewest = FewestAlive(s_iSkyTicks);
		AssertTrue("a light sky after it, never an empty one", fewest >= 1);
		AssertTrue("in the light part too", PerTen(s_iStageBursts, NyStage_Light) >= 18);
		AssertTrue("which leaves the vote its quiet", PerTen(s_iStageSounds, NyStage_Light) <= 25);
	}
}

/** The checks above are worth something: they see a hole in the sky and a stage that stopped. */
void Test_FireworksGapFound()
{
	PlayShow(NyShow_Full, NY_BUDGET, NY_SHOW, 0, 1);
	AssertTrue("the show has none", LongestGap() <= TEST_GAP);
	for (int tick = 200; tick < 200 + 2 * TEST_GAP; tick++)
	{
		s_iSkyBursts[tick] = 0;
	}
	AssertTrue("two seconds without a burst are found", LongestGap() >= 2 * TEST_GAP);
	PlayShow(NyShow_Full, 0, NY_SHOW, 0, 1);
	AssertEq("no budget: nothing goes up", LongestGap(), s_iSkyTicks);
	AssertEq("and the sky is empty", FewestAlive(s_iSkyTicks), 0);
}

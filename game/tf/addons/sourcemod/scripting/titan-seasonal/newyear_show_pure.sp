// titan-seasonal: the pure part of the fireworks (titantf/titan#1540), shared by
// the New Year show (newyear_show.sp) and the MvM victory show
// (fireworks_victory.sp): how many bursts, shells and sounds go off when, which
// stock effects and sounds they are, and how much of it one player may be sent.
//
// The plan is written per player and per ten seconds, and NY_Due spreads it
// evenly over the ticks, so the sky never empties between two volleys. Most
// bursts are small and short (16 to 50 particles for about a second); a big one
// only goes to a player whose budget has room for it and the small ones after
// it. Until #1540's second round the middle of the show filled 40 % of the
// budget with effects of 100 to 240 particles for up to 5 s: about one burst a
// second. Budgets are as they were; the effects are cheaper and staggered.
//
// Included by titan-seasonal.sp and by tests/test-titan-seasonal.sp
// (`bun run game:test:sm`). Needs newyear_pure.sp first.

#define NY_TICKS         4    // ticks of a show per second

enum NyShow
{
	NyShow_Full,                 // the New Year
	NyShow_Mvm,                  // the New Year on MvM
	NyShow_Victory               // an MvM mission won
}

// All by show and stage (opening, steady, finale, light), per ten seconds.

/** Bursts every player is sent, the shells' they can see among them. */
static const int g_iNYBursts[3][4] =
{
	{ 60, 50, 80, 20 },
	{ 45, 40, 60, 20 },
	{ 50, 45, 70, 20 }
};

/** Of those, the ones that are big when there is room. */
static const int g_iNYHeavy[3][4] =
{
	{ 16, 12, 30, 3 },
	{ 12, 10, 20, 3 },
	{ 14, 12, 20, 3 }
};

/** Shells from the ground, on the whole map (on RED's side of it for a victory). */
static const int g_iNYShells[3][4] =
{
	{ 20, 15, 30, 5 },
	{ 15, 12, 20, 5 },
	{ 15, 12, 20, 5 }
};

/** The table column of a stage; -1 when nothing goes up. */
static int NY_Column(NyStage stage)
{
	return stage == NyStage_Over ? -1 : view_as<int>(stage);
}

int NY_PlanBursts(NyShow show, NyStage stage)
{
	int column = NY_Column(stage);
	return column == -1 ? 0 : g_iNYBursts[view_as<int>(show)][column];
}

int NY_PlanHeavy(NyShow show, NyStage stage)
{
	int column = NY_Column(stage);
	return column == -1 ? 0 : g_iNYHeavy[view_as<int>(show)][column];
}

int NY_PlanShells(NyShow show, NyStage stage)
{
	int column = NY_Column(stage);
	return column == -1 ? 0 : g_iNYShells[view_as<int>(show)][column];
}

/** How many of `plan` things per ten seconds are due on this tick (0 or more): evenly spread. */
int NY_Due(int plan, int tick)
{
	return (tick + 1) * plan / (10 * NY_TICKS) - tick * plan / (10 * NY_TICKS);
}

/** The show is `running` now: true when that is news, once for each start and end (`told`: the last thing said). */
bool NY_IsNews(bool &told, bool running)
{
	bool news = told != running;
	told = running;
	return news;
}

/** The part of a player's budget a stage may fill. */
int NY_StageBudget(int budget, NyStage stage)
{
	switch (stage)
	{
		case NyStage_Opening:
		{
			return budget * 90 / 100;
		}
		case NyStage_Steady:
		{
			return budget * 70 / 100;
		}
		case NyStage_Finale:
		{
			return budget;
		}
		case NyStage_Light:
		{
			return budget * 50 / 100;
		}
	}
	return 0;
}

/** Where burst number `n` in front of a player goes: up from the horizon, off their aim and away, each step somewhere else. */
void NY_Aim(int n, float &up, float &aside, float &away)
{
	static const float ups[] = { 14.0, 36.0, 22.0, 46.0, 10.0, 30.0 };
	static const float asides[] = { -40.0, 18.0, 50.0, -12.0, 32.0, -56.0, 4.0 };
	static const float aways[] = { 0.55, 0.9, 0.35, 0.75, 1.0 };
	up = ups[n % sizeof(ups)];
	aside = asides[n % sizeof(asides)];
	away = aways[n % sizeof(aways)];
}

/** How far up its climb shell number `n` bursts, 0 to 1. */
float NY_ShellHeight(int n)
{
	static const float heights[] = { 0.55, 0.95, 0.4, 0.75, 1.0, 0.65 };
	return heights[n % sizeof(heights)];
}

#define NY_BUDGET         1000 // particles of the show one player may have alive at once
#define NY_BUDGET_MVM     350  // on MvM, where the robots take their share already
#define NY_BUDGET_VICTORY 600  // when the mission is won: the robots are gone (the old show had no budget and some 2,500 alive)
#define NY_CROWD          8    // more players and robots than this: less for each
#define NY_MAX_INTENSITY  2.0

/**
 * The particles of the show one player may have alive at once (0 = no
 * effects): less with many players or robots, least on MvM, and less again
 * while snow fills the view (`busy`).
 */
int NY_Budget(int humans, int bots, NyShow show, bool busy, float intensity)
{
	if (intensity <= 0.0)
	{
		return 0;
	}
	if (intensity > NY_MAX_INTENSITY)
	{
		intensity = NY_MAX_INTENSITY;
	}
	int over = humans + bots - NY_CROWD;
	int percent = over > 0 ? 100 - over * 5 / 2 : 100;
	if (percent < 40)
	{
		percent = 40;
	}
	if (busy)
	{
		percent = percent * 6 / 10;
	}
	int most = show == NyShow_Full ? NY_BUDGET : (show == NyShow_Mvm ? NY_BUDGET_MVM : NY_BUDGET_VICTORY);
	return RoundToNearest(float(most * percent / 100) * intensity);
}

// The stock TF2 effects of the shows. Every one ends by itself: a temp entity
// at a spot in the world cannot be stopped, so a looping system (such as the
// old fireworks' utaunt_firework_teamcolor_red: about 1180 particles, for ever)
// must never be listed here; its burst alone (red_stars3) is, in NY_KIND_OLD.
// Particles and seconds counted from TF2's own .pcf files.
#define NY_FX            30
#define NY_FX_LIFE_MAX   5.0
#define NY_FX_SMALL      32   // the most particles of a small burst once a stage's share is mostly used
#define NY_FX_TINY       16   // and of one that may still go up when it is full, inside the budget

#define NY_KIND_BIG      0    // hundreds of units wide: far off and high up
#define NY_KIND_MID      1
#define NY_KIND_SPARK    2    // small and short: most of the show, the countdown, tight rooms
#define NY_KIND_OLD      3    // the bursts of the first fireworks (#1328)
#define NY_KIND_GLOW     4    // the flash in the middle of one of those
#define NY_KIND_CONFETTI 5    // with balloons: spawn doors and objectives
#define NY_KIND_RAIN     6    // confetti around a player, and on a kill

static const char g_sNYFx[NY_FX][] =
{
	"eb_tp_normal_bits",                  // a blue and purple ball
	"merasmus_tp_bits",                   // a green ball
	"green_wof_sparks",                   // sparks that rain down
	"drg_cow_explosioncore_normal",       // a red flash with sparks
	"drg_cow_explosioncore_normal_blue",
	"mini_fireworks",                     // blue stars trailing gold and magenta
	"powerup_supernova_explode_red_spikes",  // a ring
	"powerup_supernova_explode_blue_spikes",
	"tada_sparkleburst",                  // a twinkling ball
	"utaunt_arcane_green_sparkle_start",  // a ring of twinkles
	"utaunt_arcane_purple_sparkle_start",
	"drg_cow_explosion_sparks",           // red
	"drg_cow_explosion_sparks_blue",
	"mvm_cash_explosion_embers",          // orange
	"wrenchmotron_teleport_sparks",       // white
	"taunt_pyro_balloon_explosion_stars", // gold
	"taunt_conga_fireworks01",            // orange to green, with a flash
	"taunt_conga_fireworks02",
	"utaunt_firework_red_stars3",
	"utaunt_firework_blue_stars3",
	"ExplosionCore_MidAir_Flare",         // an orange burst
	"bday_confetti",
	"achieved",                           // the star of an achievement, with mini_fireworks
	"lowV_impactglow",
	"bday_confetti",
	"finishline_confetti",
	"bday_confetti_colors",
	"tr_bday_confetti_colors",
	"taunt_conga_confetti01",
	"taunt_conga_confetti02"
};

static const int g_iNYFxKind[NY_FX] =
{
	NY_KIND_BIG, NY_KIND_BIG, NY_KIND_BIG, NY_KIND_BIG, NY_KIND_BIG,
	NY_KIND_MID, NY_KIND_MID, NY_KIND_MID, NY_KIND_MID, NY_KIND_MID, NY_KIND_MID,
	NY_KIND_SPARK, NY_KIND_SPARK, NY_KIND_SPARK, NY_KIND_SPARK, NY_KIND_SPARK, NY_KIND_SPARK, NY_KIND_SPARK,
	NY_KIND_OLD, NY_KIND_OLD, NY_KIND_OLD, NY_KIND_OLD, NY_KIND_OLD,
	NY_KIND_GLOW,
	NY_KIND_CONFETTI, NY_KIND_CONFETTI,
	NY_KIND_RAIN, NY_KIND_RAIN, NY_KIND_RAIN, NY_KIND_RAIN
};

/** Particles one of them has alive. */
static const int g_iNYFxWeight[NY_FX] =
{
	120, 120, 101, 92, 92,
	211, 100, 100, 64, 30, 30,
	50, 50, 40, 32, 32, 16, 16,
	240, 240, 98, 100, 212,
	3,
	100, 100,
	32, 32, 16, 16
};

/** Seconds until its last particle is gone. */
static const float g_flNYFxLife[NY_FX] =
{
	2.5, 1.5, 3.0, 1.2, 1.2,
	3.6, 1.0, 1.0, 1.8, 3.0, 3.0,
	1.3, 1.3, 1.1, 1.0, 1.2, 1.5, 1.5,
	3.6, 3.6, 2.5, 5.0, 4.0,
	0.5,
	5.0, 5.0,
	3.0, 5.0, 4.0, 4.0
};

void NY_FxName(int fx, char[] out, int maxlen)
{
	strcopy(out, maxlen, g_sNYFx[fx]);
}

int NY_FxKind(int fx)
{
	return g_iNYFxKind[fx];
}

int NY_FxWeight(int fx)
{
	return g_iNYFxWeight[fx];
}

float NY_FxLife(int fx)
{
	return g_flNYFxLife[fx];
}

/** One effect of `kind` with at most `room` particles, by `roll` (0 or more); -1 when none fits. */
int NY_PickFx(int kind, int room, int roll)
{
	int fits[NY_FX];
	int count = 0;
	for (int fx = 0; fx < NY_FX; fx++)
	{
		if (g_iNYFxKind[fx] == kind && g_iNYFxWeight[fx] <= room)
		{
			fits[count++] = fx;
		}
	}
	return count == 0 ? -1 : fits[roll % count];
}

#define NY_ROOM_BIG      80   // percent of the stage's share a big effect may fill: the rest is for sparks
#define NY_ROOM_CONFETTI 85   // and confetti
#define NY_ROOM_SMALL    60   // past this much only the smaller sparks

/**
 * The effect for a burst of `kind` for a player with `load` particles alive,
 * in a stage that may fill `share` of their `budget`; -1 when none fits. A big
 * one that does not fit becomes a spark, and there is a tiny one up to the
 * budget itself, so a burst is nearly never left out.
 */
int NY_PickBurst(int kind, int load, int budget, int share, int roll)
{
	if (kind >= NY_KIND_CONFETTI)
	{
		int space = share * NY_ROOM_CONFETTI / 100 - load;
		int paper = NY_PickFx(kind, space, roll);
		return paper == -1 ? NY_PickFx(NY_KIND_RAIN, space, roll) : paper;
	}
	int fx = kind == NY_KIND_SPARK ? -1 : NY_PickFx(kind, share * NY_ROOM_BIG / 100 - load, roll);
	if (fx != -1)
	{
		return fx;
	}
	int room = share - load;
	if (load > share * NY_ROOM_SMALL / 100 && room > NY_FX_SMALL)
	{
		room = NY_FX_SMALL;
	}
	fx = NY_PickFx(NY_KIND_SPARK, room, roll);
	if (fx != -1)
	{
		return fx;
	}
	room = budget - load;
	return NY_PickFx(NY_KIND_SPARK, room < NY_FX_TINY ? room : NY_FX_TINY, roll);
}

/** Effects alive at `now`, from the times they end. */
int NY_Alive(const float[] ends, int size, float now)
{
	int alive = 0;
	for (int i = 0; i < size; i++)
	{
		if (ends[i] > now)
		{
			alive++;
		}
	}
	return alive;
}

/** Particles alive at `now`. */
int NY_Load(const float[] ends, const int[] weights, int size, float now)
{
	int load = 0;
	for (int i = 0; i < size; i++)
	{
		if (ends[i] > now)
		{
			load += weights[i];
		}
	}
	return load;
}

/** Books an effect in a player's budget; false, and nothing booked, when it does not fit. */
bool NY_Take(float[] ends, int[] weights, int size, float now, int weight, float life, int budget)
{
	if (NY_Load(ends, weights, size, now) + weight > budget)
	{
		return false;
	}
	for (int i = 0; i < size; i++)
	{
		if (ends[i] <= now)
		{
			ends[i] = now + life;
			weights[i] = weight;
			return true;
		}
	}
	return false;
}

// The stock TF2 sounds. They cost no particles, but every one holds a mix
// channel of the player's game while it plays, so each player hears at most
// NY_Voices of them at once, softly, under voice chat and the announcer.
#define NY_SOUNDS        19
#define NY_VOICES_MAX    24

#define NY_SOUND_LAUNCH  0
#define NY_SOUND_BANG    1
#define NY_SOUND_CRACKLE 2

static const char g_sNYSounds[NY_SOUNDS][] =
{
	"weapons/flare_detonator_launch.wav",  // the first fireworks'
	"weapons/flaregun_shoot.wav",
	"passtime/projectile_swoosh1.wav",
	"passtime/projectile_swoosh3.wav",
	"passtime/projectile_swoosh5.wav",
	"weapons/flare_detonator_explode.wav", // the first fireworks'
	"weapons/airstrike_small_explosion_01.wav",
	"weapons/airstrike_small_explosion_02.wav",
	"weapons/airstrike_small_explosion_03.wav",
	"weapons/air_burster_explode1.wav",
	"weapons/air_burster_explode2.wav",
	"weapons/air_burster_explode3.wav",
	"weapons/barret_arm_fizzle.wav",       // short, so more often
	"weapons/barret_arm_fizzle.wav",
	"weapons/barret_arm_fizzle.wav",
	"items/summer/summer_fireworks1.wav",
	"items/summer/summer_fireworks2.wav",
	"items/summer/summer_fireworks3.wav",
	"items/summer/summer_fireworks4.wav"
};

static const int g_iNYSoundKind[NY_SOUNDS] =
{
	NY_SOUND_LAUNCH, NY_SOUND_LAUNCH, NY_SOUND_LAUNCH, NY_SOUND_LAUNCH, NY_SOUND_LAUNCH,
	NY_SOUND_BANG, NY_SOUND_BANG, NY_SOUND_BANG, NY_SOUND_BANG, NY_SOUND_BANG, NY_SOUND_BANG, NY_SOUND_BANG,
	NY_SOUND_CRACKLE, NY_SOUND_CRACKLE, NY_SOUND_CRACKLE, NY_SOUND_CRACKLE, NY_SOUND_CRACKLE, NY_SOUND_CRACKLE, NY_SOUND_CRACKLE
};

/** Seconds each one plays. */
static const float g_flNYSoundLife[NY_SOUNDS] =
{
	3.1, 2.0, 0.5, 0.5, 0.5,
	3.0, 1.9, 1.9, 1.9, 2.2, 2.2, 2.2,
	0.8, 0.8, 0.8, 4.0, 4.6, 5.1, 4.1
};

/** One sound of `kind`, by `roll` (0 or more). */
int NY_PickSound(int kind, int roll)
{
	int fits[NY_SOUNDS];
	int count = 0;
	for (int sound = 0; sound < NY_SOUNDS; sound++)
	{
		if (g_iNYSoundKind[sound] == kind)
		{
			fits[count++] = sound;
		}
	}
	return fits[roll % count];
}

void NY_SoundName(int sound, char[] out, int maxlen)
{
	strcopy(out, maxlen, g_sNYSounds[sound]);
}

float NY_SoundLife(int sound)
{
	return g_flNYSoundLife[sound];
}

/** Sounds of the show one player may hear at once: a small part of the game's mix channels. */
int NY_Voices(NyShow show, NyStage stage)
{
	if (stage == NyStage_Light)
	{
		return 6;
	}
	return show == NyShow_Full ? NY_VOICES_MAX : (show == NyShow_Mvm ? 20 : 16);
}

/** Books a sound of `seconds` for a player; false, and nothing booked, when `voices` are playing already. */
bool NY_TakeVoice(float[] ends, int size, float now, float seconds, int voices)
{
	if (NY_Alive(ends, size, now) >= voices)
	{
		return false;
	}
	for (int i = 0; i < size; i++)
	{
		if (ends[i] <= now)
		{
			ends[i] = now + seconds;
			return true;
		}
	}
	return false;
}

/** How loud: under voice chat and the announcer (1.0), softest during the MvM mission vote. */
float NY_Volume(NyShow show, NyStage stage)
{
	float volume = show == NyShow_Full ? 0.45 : 0.35;
	return stage == NyStage_Light ? volume * 0.6 : volume;
}

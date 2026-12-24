// titan-seasonal: the pure part of the fireworks' sounds (titantf/titan#1540):
// which stock TF2 sounds they are, how long each plays, how loud, and how many
// one player hears at once. Included by titan-seasonal.sp and by
// tests/test-titan-seasonal.sp (`bun run game:test:sm`). Needs
// newyear_show_pure.sp first.

// The stock TF2 sounds. They cost no particles, but every one holds a mix
// channel of the player's game while it plays, so each player hears at most
// NY_Voices of them at once, softly, under voice chat and the announcer.
#define NY_SOUNDS        27
#define NY_VOICES_MAX    16     // around the player
#define NY_BOOMS_MAX     12     // and from the sky: together fewer than the first fireworks' 40 at once

#define NY_SOUND_LAUNCH  0
#define NY_SOUND_BANG    1
#define NY_SOUND_CRACKLE 2
#define NY_SOUND_BOOM    3      // a big burst in the sky (#1768)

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
	"items/summer/summer_fireworks4.wav",
	"mvm/giant_common/giant_common_explodes_01.wav",
	"mvm/giant_common/giant_common_explodes_02.wav",
	"items/pumpkin_explode1.wav",
	"items/pumpkin_explode2.wav",
	"items/pumpkin_explode3.wav",
	"weapons/loose_cannon_explode.wav",
	"ambient/explosions/explode_4.wav",
	"ambient/explosions/explode_9.wav"
};

static const int g_iNYSoundKind[NY_SOUNDS] =
{
	NY_SOUND_LAUNCH, NY_SOUND_LAUNCH, NY_SOUND_LAUNCH, NY_SOUND_LAUNCH, NY_SOUND_LAUNCH,
	NY_SOUND_BANG, NY_SOUND_BANG, NY_SOUND_BANG, NY_SOUND_BANG, NY_SOUND_BANG, NY_SOUND_BANG, NY_SOUND_BANG,
	NY_SOUND_CRACKLE, NY_SOUND_CRACKLE, NY_SOUND_CRACKLE, NY_SOUND_CRACKLE, NY_SOUND_CRACKLE, NY_SOUND_CRACKLE, NY_SOUND_CRACKLE,
	NY_SOUND_BOOM, NY_SOUND_BOOM, NY_SOUND_BOOM, NY_SOUND_BOOM, NY_SOUND_BOOM, NY_SOUND_BOOM, NY_SOUND_BOOM, NY_SOUND_BOOM
};

/** Seconds each one plays (the booms: at most, from the size of their files). */
static const float g_flNYSoundLife[NY_SOUNDS] =
{
	3.1, 2.0, 0.5, 0.5, 0.5,
	3.0, 1.9, 1.9, 1.9, 2.2, 2.2, 2.2,
	0.8, 0.8, 0.8, 4.0, 4.6, 5.1, 4.1,
	2.3, 2.5, 2.7, 2.8, 2.8, 4.2, 3.0, 3.6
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

/** Sounds around them one player may hear at once: a small part of the game's mix channels. */
int NY_Voices(NyShow show, NyStage stage)
{
	if (stage == NyStage_Light)
	{
		return 4;
	}
	return show == NyShow_Full ? NY_VOICES_MAX : 14;
}

/** And booms from the sky. */
int NY_Booms(NyShow show, NyStage stage)
{
	if (stage == NyStage_Light)
	{
		return 2;
	}
	return show == NyShow_Full ? NY_BOOMS_MAX : 10;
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

/** A boom fills the sky, still under voice chat; half as loud in the light part. */
float NY_BoomVolume(NyShow show, NyStage stage)
{
	float volume = show == NyShow_Full ? 0.8 : 0.65;
	return stage == NyStage_Light ? volume * 0.5 : volume;
}

// titan-seasonal: the sounds of the fireworks (titantf/titan#1540, #1768). Which
// they are, how loud and how many at once: newyear_sound_pure.sp.
//
//   - A burst around the players bangs where it is.
//   - One in the 3D skybox is far outside the map, so its boom comes from where
//     each player sees it, close enough to be loud. Everyone hears the shells'
//     booms, indoors too, softer there.
// All of it is a game sound, so it follows the player's own volume.

#define NYSOUND_SKY  500.0        // how far off a sound from the sky plays

static float s_flVoices[MAXPLAYERS + 1][NY_VOICES_MAX]; // the sounds they are hearing
static float s_flBooms[MAXPLAYERS + 1][NY_BOOMS_MAX];   // and the booms
static int s_iBangs;
static int s_iBooms;

void NYFx_SoundsOnMapStart()
{
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		for (int i = 0; i < NY_VOICES_MAX; i++)
		{
			s_flVoices[client][i] = 0.0; // game time starts over with the map
		}
		for (int i = 0; i < NY_BOOMS_MAX; i++)
		{
			s_flBooms[client][i] = 0.0;
		}
	}
	char name[64];
	for (int sound = 0; sound < NY_SOUNDS; sound++)
	{
		NY_SoundName(sound, name, sizeof(name));
		PrecacheSound(name);
	}
}

/** The bang of a burst, and by turns a crackle after it or the whistle of the next one; in the light part every other bang alone. */
void NYFx_BurstSounds(const float pos[3], bool shell, const int[] clients, int count)
{
	bool even = ++s_iBangs % 2 == 0;
	if (g_nNYStage == NyStage_Light)
	{
		if (even)
		{
			NYFx_Sound(NY_SOUND_BANG, pos, clients, count);
		}
		return;
	}
	NYFx_Sound(NY_SOUND_BANG, pos, clients, count);
	if (even)
	{
		NYFx_Sound(NY_SOUND_CRACKLE, pos, clients, count, GetRandomFloat(0.2, 0.5));
	}
	else if (!shell) // a shell had its own from the ground
	{
		float below[3];
		below = pos;
		below[2] -= 400.0;
		NYFx_Sound(NY_SOUND_LAUNCH, below, clients, count);
	}
}

/** A shell leaves the ground: heard by the players within `range`. */
void NYFx_Whistle(const float pos[3], float range)
{
	int clients[MAXPLAYERS + 1];
	NYFx_Sound(NY_SOUND_LAUNCH, pos, clients, NYFx_Near(pos, range, clients));
}

/** The hiss of a fountain. */
void NYFx_Crackle(const float pos[3], const int[] clients, int count)
{
	NYFx_Sound(NY_SOUND_CRACKLE, pos, clients, count);
}

/** The boom of a big ball over the players. */
void NYFx_Boom(const float pos[3], const int[] clients, int count)
{
	if (NYFx_BoomsNow())
	{
		NYFx_Sound(NY_SOUND_BOOM, pos, clients, count);
	}
}

/** Every burst booms, in the light part every other one. */
bool NYFx_BoomsNow()
{
	return ++s_iBooms % 2 == 0 || g_nNYStage != NyStage_Light;
}

/** A sound of something at `spot` in the 3D skybox, for each of `clients` from where they see it, `loud` times as loud. */
void NYFx_SkySound(int kind, const float spot[3], const int[] clients, int count, float loud = 1.0)
{
	int heard = 0;
	for (int i = 0; i < count; i++)
	{
		float eye[3], dir[3], pos[3];
		int one[1];
		one[0] = clients[i];
		Skybox_Sight(clients[i], spot, eye, dir);
		Volley_Along(eye, dir, NYSOUND_SKY, pos);
		heard += NYFx_Emit(kind, pos, one, 1, 0.0, loud);
	}
	NYFx_AddSounds(heard);
}

/** One sound of `kind` at `pos`, `delay` seconds from now, for the ones among `clients` who do not hear enough of them already. */
static void NYFx_Sound(int kind, const float pos[3], const int[] clients, int count, float delay = 0.0)
{
	NYFx_AddSounds(NYFx_Emit(kind, pos, clients, count, delay, 1.0));
}

static void NYFx_AddSounds(int heard)
{
	if (heard > 0)
	{
		NYFx_Add(NYNum_Sounds);
		NYFx_Add(NYNum_Heard, heard);
	}
}

/** Plays it; a player who hears all their booms already gets a bang instead. Returns how many hear it. */
static int NYFx_Emit(int kind, const float pos[3], const int[] clients, int count, float delay, float loud)
{
	int sound = NY_PickSound(kind, GetRandomInt(0, 1000));
	float seconds = delay + NY_SoundLife(sound);
	bool boom = kind == NY_SOUND_BOOM;
	int hear[MAXPLAYERS + 1], rest[MAXPLAYERS + 1];
	int listeners = 0;
	int others = 0;
	float now = GetGameTime();
	for (int i = 0; i < count; i++)
	{
		int client = clients[i];
		if (boom ? NY_TakeVoice(s_flBooms[client], NY_BOOMS_MAX, now, seconds, NY_Booms(g_nNYShow, g_nNYStage))
			: NY_TakeVoice(s_flVoices[client], NY_VOICES_MAX, now, seconds, NY_Voices(g_nNYShow, g_nNYStage)))
		{
			hear[listeners++] = client;
		}
		else
		{
			rest[others++] = client;
		}
	}
	if (listeners > 0)
	{
		char sample[64];
		NY_SoundName(sound, sample, sizeof(sample));
		float volume = (boom ? NY_BoomVolume(g_nNYShow, g_nNYStage) : NY_Volume(g_nNYShow, g_nNYStage)) * loud;
		int level = boom ? SNDLEVEL_RAIDSIREN : (kind == NY_SOUND_BANG ? SNDLEVEL_SNOWMOBILE : SNDLEVEL_SCREAMING);
		EmitSound(hear, listeners, sample, SOUND_FROM_WORLD, SNDCHAN_AUTO, level, SND_NOFLAGS, volume,
			GetRandomInt(85, 115), _, pos, _, _, delay > 0.0 ? now + delay : 0.0);
	}
	return listeners + (boom && others > 0 ? NYFx_Emit(NY_SOUND_BANG, pos, rest, others, delay, loud) : 0);
}

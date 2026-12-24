// titan-saysounds: the sounds and their game files, the same list as
// packages/contracts/src/say-sounds.ts (scripts/game/say-sounds.test.ts keeps
// the two the same). It is in the plugin and not in a config file, because a
// plugin update of a server does not bring config files. Every file is one of
// TF2's own, so players download nothing.
// A release build puts the list merged in titantf/Saysounds over this one
// (game/scripts/saysounds.py, titantf/titan#153): its clips and its new words.

#define SAY_SOUND_MAX 64
#define SAY_SLUG_LEN 32
#define SAY_WORD_LEN 32

// Only in a release build.
#tryinclude <titan/saysounds_list>
#if !defined TITAN_SAYSOUNDS_LIST

/** "slug|name|word": the item's function, its name, and the chat message that plays it. */
static const char s_sSoundRows[][] =
{
	"nope|Nope|nope",
	"no|No|no",
	"yes|Yes|yes",
	"well|Well|well",
	"how|How|how",
	"sss|Sss|sss",
	"hell|Hell|hell",
	"boo|Boo|boo",
	"patience|Patience|patience",
	"suck|Suck|suck",
	"disaster|Disaster|disaster",
	"whats_the_matter|What's the Matter|what's the matter",
	"plot_twist|Plot Twist|plot twist",
	"claps|Claps|claps",
	"wow|Wow|wow",
	"pow|Pow|pow",
	"oops|Oops|oops",
	"burp|Burp|burp",
	"moan|Moan|moan",
	"achievement|Achievement|achievement",
	"cheers|Cheers|*cheers*",
	"howl|Howl|howl",
	"ahh|Ahh|ahh",
	"horn|Horn|*horn*",
	"lol|LOL|lol",
	"lmao|LMAO|lmao"
};

/** "slug|file under sound/", the clips of a sound together; one of them plays each time. */
static const char s_sClipRows[][] =
{
	"nope|vo/engineer_no01.mp3",
	"no|vo/heavy_no02.mp3",
	"yes|vo/heavy_yes02.mp3",
	"well|vo/heavy_yes03.mp3",
	"how|vo/heavy_jeers09.mp3",
	"sss|vo/demoman_jeers02.mp3",
	"hell|vo/demoman_jeers08.mp3",
	"boo|vo/heavy_jeers01.mp3",
	"patience|vo/medic_jeers06.mp3",
	"suck|vo/scout_jeers10.mp3",
	"disaster|vo/spy_jeers04.mp3",
	"whats_the_matter|vo/heavy_singing05.mp3",
	"plot_twist|ambient_mp3/medieval_thunder2.mp3",
	"claps|misc/boring_applause_1.wav",
	"wow|misc/killstreak.wav",
	"pow|misc/sniper_railgun_double_kill.wav",
	"oops|misc/banana_slip.wav",
	"burp|vo/taunts/demo/taunt_demo_burp_03.mp3",
	"burp|vo/taunts/engy/eng_guzzle_04_burp.mp3",
	"moan|player/crit_death1.wav",
	"moan|player/crit_death2.wav",
	"moan|player/crit_death3.wav",
	"moan|player/crit_death4.wav",
	"moan|player/crit_death5.wav",
	"achievement|misc/achievement_earned.wav",
	"cheers|ambient_mp3/bumper_car_cheer1.mp3",
	"cheers|ambient_mp3/bumper_car_cheer2.mp3",
	"cheers|ambient_mp3/bumper_car_cheer3.mp3",
	"cheers|passtime/crowd_cheer.wav",
	"howl|vo/wolf_howl_01.mp3",
	"howl|vo/wolf_howl_02.mp3",
	"howl|vo/wolf_howl_03.mp3",
	"ahh|vo/demoman_sf12_falling01.mp3",
	"ahh|vo/heavy_scram2012_falling01.mp3",
	"ahh|vo/medic_sf12_falling01.mp3",
	"ahh|vo/scout_sf12_falling01.mp3",
	"ahh|vo/scout_sf12_falling02.mp3",
	"ahh|vo/scout_sf12_falling03.mp3",
	"ahh|vo/soldier_sf12_falling01.mp3",
	"ahh|vo/soldier_sf12_falling02.mp3",
	"ahh|vo/spy_sf12_falling01.mp3",
	"ahh|vo/spy_sf12_falling02.mp3",
	"horn|ambient_mp3/mvm_warehouse/car_horn_01.mp3",
	"horn|ambient_mp3/mvm_warehouse/car_horn_02.mp3",
	"horn|ambient_mp3/mvm_warehouse/car_horn_03.mp3",
	"horn|ambient_mp3/mvm_warehouse/car_horn_04.mp3",
	"horn|ambient_mp3/mvm_warehouse/car_horn_05.mp3",
	"lol|vo/scout_laughshort01.mp3",
	"lol|vo/soldier_laughshort01.mp3",
	"lol|vo/heavy_laughshort01.mp3",
	"lol|vo/medic_laughshort01.mp3",
	"lol|vo/sniper_laughshort01.mp3",
	"lol|vo/spy_laughshort01.mp3",
	"lmao|vo/scout_laughlong01.mp3",
	"lmao|vo/soldier_laughlong01.mp3",
	"lmao|vo/heavy_laughlong01.mp3",
	"lmao|vo/medic_laughlong01.mp3",
	"lmao|vo/sniper_laughlong01.mp3",
	"lmao|vo/spy_laughlong01.mp3"
};

#endif

int g_iSounds;
char g_sSlug[SAY_SOUND_MAX][SAY_SLUG_LEN];
char g_sName[SAY_SOUND_MAX][SAY_WORD_LEN];
char g_sWord[SAY_SOUND_MAX][SAY_WORD_LEN];
static int s_iFirstClip[SAY_SOUND_MAX];
static int s_iClips[SAY_SOUND_MAX];

static void Sounds_ClipPath(int row, char[] path, int maxlen)
{
	int bar = FindCharInString(s_sClipRows[row], '|');
	strcopy(path, maxlen, s_sClipRows[row][bar + 1]);
}

void Sounds_Init()
{
	char parts[3][64];
	g_iSounds = 0;
	for (int i = 0; i < sizeof(s_sSoundRows) && g_iSounds < SAY_SOUND_MAX; i++)
	{
		ExplodeString(s_sSoundRows[i], "|", parts, sizeof(parts), sizeof(parts[]));
		strcopy(g_sSlug[g_iSounds], sizeof(g_sSlug[]), parts[0]);
		strcopy(g_sName[g_iSounds], sizeof(g_sName[]), parts[1]);
		strcopy(g_sWord[g_iSounds], sizeof(g_sWord[]), parts[2]);
		g_iSounds++;
	}
	for (int i = 0; i < sizeof(s_sClipRows); i++)
	{
		ExplodeString(s_sClipRows[i], "|", parts, sizeof(parts), sizeof(parts[]));
		int sound = Sounds_BySlug(parts[0]);
		if (sound == -1)
		{
			LogError("The clip %s belongs to no sound", s_sClipRows[i]);
			continue;
		}
		if (s_iClips[sound] == 0)
		{
			s_iFirstClip[sound] = i;
		}
		s_iClips[sound]++;
	}
}

/** Every map: the game plays only sounds it has precached. */
void Sounds_Precache()
{
	char path[PLATFORM_MAX_PATH];
	for (int i = 0; i < sizeof(s_sClipRows); i++)
	{
		Sounds_ClipPath(i, path, sizeof(path));
		PrecacheSound(path, true);
	}
}

/** Index of the sound with this slug, or -1. */
int Sounds_BySlug(const char[] slug)
{
	for (int i = 0; i < g_iSounds; i++)
	{
		if (StrEqual(slug, g_sSlug[i]))
		{
			return i;
		}
	}
	return -1;
}

/** Index of the sound a whole chat message plays, or -1. Upper and lower case are the same. */
int Sounds_ByMessage(const char[] message)
{
	char text[SAY_WORD_LEN * 2];
	strcopy(text, sizeof(text), message);
	TrimString(text);
	// The curly apostrophe of a phone keyboard or a pasted text.
	ReplaceString(text, sizeof(text), "\xE2\x80\x99", "'");
	for (int i = 0; i < g_iSounds; i++)
	{
		if (StrEqual(text, g_sWord[i], false))
		{
			return i;
		}
	}
	return -1;
}

/** One of the sound's clips, relative to sound/. */
void Sounds_RandomClip(int sound, char[] path, int maxlen)
{
	int last = s_iFirstClip[sound] + s_iClips[sound] - 1;
	Sounds_ClipPath(GetRandomInt(s_iFirstClip[sound], last), path, maxlen);
}

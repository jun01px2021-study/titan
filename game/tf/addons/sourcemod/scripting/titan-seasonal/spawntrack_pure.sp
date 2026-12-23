// titan-seasonal: the pure part of the season's spawn room music (#162): which
// stock TF2 track belongs to which holiday, and the pick for one map. Included
// after pure.sp (the Holiday enum) by titan-seasonal.sp and by
// tests/test-titan-seasonal.sp. Every file ships with TF2, so nobody downloads
// anything. TF2 has no Christmas song of its own: the two calm menu tracks
// open with a shake of its jingle bells. It has nothing for Lunar New Year.

/** Bell shakes: misc/jingle_bells/jingle_bells_nm_01.wav to _05.wav. */
#define SPAWNTRACK_BELLS 5

static const Holiday g_SpawnTrackHoliday[] =
{
	Holiday_Christmas, Holiday_Christmas, Holiday_Halloween, Holiday_Halloween, Holiday_RickMay
};

/** `#` marks music: the game's own music volume applies too. */
static const char g_sSpawnTrackSound[][] =
{
	"#ui/gamestartup3.mp3", "#ui/gamestartup6.mp3",
	"#ui/holiday/gamestartup_halloween.mp3", "#ui/holiday/gamestartup_halloween1.mp3",
	"#ui/holiday/gamestartup_soldier.mp3"
};

static const char g_sSpawnTrackTitle[][] =
{
	"Rocket Jump Waltz", "Petite Chou-Fleur", "Haunted Fortress 2", "Misfortune Teller", "Saluting the Fallen"
};

/** Which track plays: one of today's holidays, by `seed` (0 or more); -1 = none. */
int SpawnTrack_Pick(bool holidays[Holiday_Count], int seed)
{
	int tracks[sizeof(g_SpawnTrackHoliday)];
	int count = 0;
	for (int i = 0; i < sizeof(g_SpawnTrackHoliday); i++)
	{
		if (holidays[g_SpawnTrackHoliday[i]])
		{
			tracks[count++] = i;
		}
	}
	return count == 0 ? -1 : tracks[seed % count];
}

void SpawnTrack_Sound(int track, char[] sound, int maxlen)
{
	strcopy(sound, maxlen, g_sSpawnTrackSound[track]);
}

void SpawnTrack_Title(int track, char[] title, int maxlen)
{
	strcopy(title, maxlen, g_sSpawnTrackTitle[track]);
}

/** The bell shake a Christmas track starts with; "" for the others. */
void SpawnTrack_Intro(int track, int seed, char[] intro, int maxlen)
{
	intro[0] = '\0';
	if (g_SpawnTrackHoliday[track] == Holiday_Christmas)
	{
		Format(intro, maxlen, "misc/jingle_bells/jingle_bells_nm_%02d.wav", seed % SPAWNTRACK_BELLS + 1);
	}
}

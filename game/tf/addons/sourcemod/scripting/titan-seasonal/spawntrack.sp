// titan-seasonal: the season's music for spawn rooms (#162). One stock TF2 track
// per map (spawntrack_pure.sp) for titan-effects, which owns the rooms, the
// volume and the player setting `seasonalMusic` (titan-effects/spawnmusic.sp).

static int s_iSpawnTrackSeed;
/** The track last written to the log, so it is one line per map. */
static int s_iSpawnTrackLogged = -1;

void SpawnTrack_OnMapStart()
{
	s_iSpawnTrackSeed = GetRandomInt(0, 9999);
	s_iSpawnTrackLogged = -1;
}

static int SpawnTrack_Current()
{
	return Seasonal_IsSF2() ? -1 : SpawnTrack_Pick(g_bHoliday, s_iSpawnTrackSeed);
}

void SpawnTrack_Log()
{
	int track = SpawnTrack_Current();
	if (track != -1 && track != s_iSpawnTrackLogged)
	{
		s_iSpawnTrackLogged = track;
		char title[64];
		SpawnTrack_Title(track, title, sizeof(title));
		LogMessage("Spawn room music: %s", title);
	}
}

/** TitanSeasonal_SpawnMusic (include/titan/seasonal.inc). */
public any Native_SpawnMusic(Handle plugin, int numParams)
{
	int track = SpawnTrack_Current();
	if (track == -1)
	{
		return false;
	}
	char text[PLATFORM_MAX_PATH];
	SpawnTrack_Sound(track, text, sizeof(text));
	SetNativeString(1, text, GetNativeCell(2));
	SpawnTrack_Title(track, text, sizeof(text));
	SetNativeString(3, text, GetNativeCell(4));
	SpawnTrack_Intro(track, s_iSpawnTrackSeed, text, sizeof(text));
	SetNativeString(5, text, GetNativeCell(6));
	return true;
}

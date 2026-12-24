// titan-matalk: our own copies of map music that players heard distorted (#1882). Episode 15 has its music as MS
// ADPCM wavs, the only ones of the Machine Attacks maps in that format, and players heard them as loud noise.
// configs/ma-music.txt (game/server/ma-music-files.txt) names our mp3 for each: before the map's entities spawn,
// its ambient_generics get the mp3 in place of the wav. An mp3 has no loop point, so the plugin starts a track
// again at its end, for as long as it is the playing one. A file the server lacks: the map keeps its own track.
#define MUSIC_LIST "configs/ma-music.txt"
#define MUSIC_FIELDS 5
#define MUSIC_CHECK 0.1

// Called from OnMapInit: the entity lump is still open for edits.
void Music_ReadMap(const char[] mapName)
{
	g_hOwn.Clear();
	if (!g_cvMusic.BoolValue)
	{
		return;
	}
	char path[PLATFORM_MAX_PATH], line[PLATFORM_MAX_PATH * 3];
	BuildPath(Path_SM, path, sizeof(path), MUSIC_LIST);
	File list = OpenFile(path, "r");
	if (list == null)
	{
		return;
	}
	char part[MUSIC_FIELDS][PLATFORM_MAX_PATH];
	int listed;
	while (list.ReadLine(line, sizeof(line)))
	{
		TrimString(line);
		if (line[0] == '\0' || line[0] == '#' || ExplodeString(line, "\t", part, sizeof(part), sizeof(part[])) != MUSIC_FIELDS
			|| !StrEqual(part[0], mapName, false))
		{
			continue;
		}
		listed++;
		OwnTrack own;
		Bare(part[1], own.map, sizeof(own.map));
		strcopy(own.own, sizeof(own.own), part[4]);
		own.length = StringToFloat(part[2]);
		FormatEx(path, sizeof(path), "sound/%s", own.own);
		if (own.length < 1.0 || !FileExists(path, true))
		{
			LogError("titan-matalk: %s is not on the server, %s keeps its own track", path, mapName);
			continue;
		}
		g_hOwn.PushArray(own);
	}
	delete list;
	if (listed > 0)
	{
		int entities = g_hOwn.Length > 0 ? Music_EditLump() : 0;
		LogMessage("titan-matalk: %s plays %d of %d music tracks from our own files (%d sound entities)", mapName, g_hOwn.Length, listed, entities);
	}
}

// Every ambient_generic with one of the tracks gets our copy. Returns how many did.
int Music_EditLump()
{
	char value[VALUE_LEN], bare[PLATFORM_MAX_PATH];
	OwnTrack own;
	int edited;
	int entries = EntityLump.Length();
	for (int i = 0; i < entries; i++)
	{
		EntityLumpEntry entry = EntityLump.Get(i);
		int k = entry.GetNextKey("message", value, sizeof(value));
		if (k != -1 && IsClass(entry, "ambient_generic"))
		{
			Bare(value, bare, sizeof(bare));
			for (int t = 0; t < g_hOwn.Length; t++)
			{
				g_hOwn.GetArray(t, own);
				if (StrEqual(own.map, bare))
				{
					entry.Update(k, NULL_STRING, own.own);
					edited++;
					break;
				}
			}
		}
		delete entry;
	}
	return edited;
}

void Music_MapStart()
{
	char path[PLATFORM_MAX_PATH];
	OwnTrack own;
	for (int t = 0; t < g_hOwn.Length; t++)
	{
		g_hOwn.GetArray(t, own);
		PrecacheSound(own.own);
		FormatEx(path, sizeof(path), "sound/%s", own.own);
		AddFileToDownloadsTable(path);
	}
	if (g_hOwn.Length > 0)
	{
		CreateTimer(MUSIC_CHECK, Timer_Music, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

// Seconds until a track starts again, 0 for the maps' own sounds: those loop by themselves or play once.
float Music_Length(const char[] bare)
{
	OwnTrack own;
	for (int t = 0; t < g_hOwn.Length; t++)
	{
		g_hOwn.GetArray(t, own);
		if (StrEqual(own.own, bare, false))
		{
			return own.length;
		}
	}
	return 0.0;
}

public Action Timer_Music(Handle timer)
{
	Track t;
	float now = GetGameTime();
	for (int i = g_hTracks.Length - 1; i >= 0; i--)
	{
		g_hTracks.GetArray(i, t);
		if (t.length <= 0.0 || now < t.again)
		{
			continue;
		}
		int entity = EntRefToEntIndex(t.ref);
		if (entity == INVALID_ENT_REFERENCE)
		{
			g_hTracks.Erase(i);
			continue;
		}
		t.again = now + t.length;
		g_hTracks.SetArray(i, t);
		g_bReplay = true;
		EmitAmbientSound(t.played, t.pos, entity, t.level, 0, t.volume, t.pitch);
		g_bReplay = false;
	}
	return Plugin_Continue;
}

void Forget(int entity, const char[] bare)
{
	Track t;
	for (int i = g_hTracks.Length - 1; i >= 0; i--)
	{
		g_hTracks.GetArray(i, t);
		if (StrEqual(t.sample, bare) && EntRefToEntIndex(t.ref) == entity)
		{
			g_hTracks.Erase(i);
		}
	}
}

// Stops every playing track, as the ambient_generic itself stops one (an ambient sound with the stop flag).
void StopTracks(const char[] why, const char[] by)
{
	Track t;
	while (g_hTracks.Length > 0)
	{
		g_hTracks.GetArray(0, t);
		g_hTracks.Erase(0);
		int entity = EntRefToEntIndex(t.ref);
		if (entity == INVALID_ENT_REFERENCE)
		{
			LogToGame("titan-matalk: music \"%s\" ended with its entity (%s)", t.sample, why);
			continue;
		}
		EmitAmbientSound(t.played, t.pos, entity, SNDLEVEL_NONE, FLAG_STOP, 0.0);
		StopSound(entity, SNDCHAN_STATIC, t.played);
		LogToGame("titan-matalk: music \"%s\" stopped by %s%s%s%s after %.0f s", t.sample, why, by[0] != '\0' ? " \"" : "", by, by[0] != '\0' ? "\"" : "", GetGameTime() - t.start);
	}
}

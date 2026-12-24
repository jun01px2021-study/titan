// titan-effects: spawn music (#305). The equipped Spawn Music item (function
// "<sound>,<loop seconds>", like a dispenser theme) loops for its owner only
// while they are alive in their own team's spawn room (func_respawnroom), and
// stops when they leave it, die, change team, disconnect or the map ends.
// Where they stand is read from the room's own shape twice a second, never
// counted from touches: a room that changed team with a player inside left the
// count too high and the music on (#1641). It plays like REM: not at all when
// the content pack is missing (`mute`), at the owner's item volume, and it
// restarts when the loadout or the settings change.
// It gives way to Upgrade Station Music (upgrademusic.sp, #1448) and to the
// Round Start Music of the server (roundstart.sp).
//
// Players without one hear the season's TF2 track (#162): titan-seasonal picks
// it (`TitanSeasonal_SpawnMusic`), it ships with the game, so it needs no
// content pack, and `seasonalMusic` in !settings turns it off. It is quieter
// and plays once per visit instead of looping, as some players idle in spawn.

#define SPAWNMUSIC_DIR_FORMAT "Titan2.1/Content/Items/78/%s.mp3"
// A stop message silences only one playing copy of a sample (#650): the loop
// timer can start the next copy just before the last one ends, so two.
#define SPAWNMUSIC_STOPS 2
#define SPAWNMUSIC_ROOMS 64
/** How often each player's place is read, so the music stops within a second. */
#define SPAWNMUSIC_CHECK_SECONDS 0.5
/** Back within this many seconds is the same visit: no second "Now Playing". */
#define MUSIC_VISIT_SECONDS 10.0
/** Start and stop lines written to the server log per map. */
#define SPAWNMUSIC_LOG_LINES 20
/** The season's track plays at this part of the player's volume. */
#define SPAWNMUSIC_SEASONAL_VOLUME 0.5

/** What to play to one player. */
enum struct SpawnMusicTrack
{
	char sound[PLATFORM_MAX_PATH];
	char title[EFFECT_NAME_LEN];
	/** Seasonal only: a short sound played once with the start; "" = none. */
	char intro[PLATFORM_MAX_PATH];
	/** Loop length in seconds; 0 = play once. */
	float length;
	bool seasonal;
}

/** The spawn rooms that are on, as entity references (Timer_SpawnMusicCheck). */
int g_iSpawnRooms[SPAWNMUSIC_ROOMS];
int g_iSpawnRoomCount;
int g_iSpawnMusicLogs;
/** The sample playing and the volume it was started at; "" = silent. */
char g_sSpawnMusicPlaying[MAXPLAYERS + 1][PLATFORM_MAX_PATH];
float g_fSpawnMusicVolume[MAXPLAYERS + 1];
bool g_bSpawnMusicSeasonal[MAXPLAYERS + 1];
/** The track announced on this visit, and when they were last in the room. */
char g_sSpawnMusicShown[MAXPLAYERS + 1][PLATFORM_MAX_PATH];
float g_fSpawnMusicInside[MAXPLAYERS + 1];
Handle g_hSpawnMusicTimer[MAXPLAYERS + 1];

void SpawnMusic_Init()
{
	HookEvent("player_spawn", Event_SpawnMusicSpawn);
	HookEvent("player_death", Event_SpawnMusicDeath);
	HookEvent("player_team", Event_SpawnMusicTeam);
}

void SpawnMusic_OnMapStart()
{
	// Map-change timers are gone (TIMER_FLAG_NO_MAPCHANGE); forget their handles.
	for (int client = 1; client <= MaxClients; client++)
	{
		SpawnMusic_Reset(client);
	}
	g_iSpawnRoomCount = 0;
	g_iSpawnMusicLogs = 0;
	CreateTimer(SPAWNMUSIC_CHECK_SECONDS, Timer_SpawnMusicCheck, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

void SpawnMusic_Reset(int client)
{
	g_hSpawnMusicTimer[client] = null;
	g_sSpawnMusicPlaying[client][0] = '\0';
	g_sSpawnMusicShown[client][0] = '\0';
	g_fSpawnMusicInside[client] = 0.0;
}

/** Reads the spawn rooms that are on, then starts or stops each player's music. */
public Action Timer_SpawnMusicCheck(Handle timer)
{
	g_iSpawnRoomCount = 0;
	int room = -1;
	while (g_iSpawnRoomCount < SPAWNMUSIC_ROOMS && (room = FindEntityByClassname(room, "func_respawnroom")) != -1)
	{
		if (GetEntProp(room, Prop_Data, "m_bDisabled") == 0)
		{
			g_iSpawnRooms[g_iSpawnRoomCount++] = EntIndexToEntRef(room);
		}
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		SpawnMusic_Update(client);
	}
	return Plugin_Continue;
}

public void Event_SpawnMusicSpawn(Event event, const char[] name, bool dontBroadcast)
{
	SpawnMusic_Update(GetClientOfUserId(event.GetInt("userid")));
}

public void Event_SpawnMusicDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0 && !(event.GetInt("death_flags") & 32)) // not a Dead Ringer feign
	{
		SpawnMusic_Stop(client);
	}
}

public void Event_SpawnMusicTeam(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0)
	{
		SpawnMusic_Stop(client);
	}
}

/** The loadout or the settings changed: play, restart or stop to match. */
void SpawnMusic_OnLoadoutChanged(int client)
{
	SpawnMusicTrack track;
	if (g_sSpawnMusicPlaying[client][0] != '\0'
		&& (!SpawnMusic_Track(client, track)
			|| !StrEqual(track.sound, g_sSpawnMusicPlaying[client])
			|| g_Settings[client].volume != g_fSpawnMusicVolume[client]))
	{
		SpawnMusic_Stop(client);
	}
	SpawnMusic_Update(client);
}

/** The track to play to `client`: their equipped Spawn Music, else the season's. */
static bool SpawnMusic_Track(int client, SpawnMusicTrack track)
{
	if (!g_Settings[client].music)
	{
		return false;
	}
	if (g_Settings[client].mute || !Voice_IsSafeName(g_sSpawnMusic[client]))
	{
		return SpawnMusic_SeasonalTrack(client, track);
	}
	Format(track.sound, sizeof(track.sound), SPAWNMUSIC_DIR_FORMAT, g_sSpawnMusic[client]);
	strcopy(track.title, sizeof(track.title), g_sSpawnMusicName[client]);
	track.intro[0] = '\0';
	track.length = g_fSpawnMusicLength[client];
	track.seasonal = false;
	return true;
}

/** The season's stock TF2 track (#162); false outside a season or when turned off. */
static bool SpawnMusic_SeasonalTrack(int client, SpawnMusicTrack track)
{
	track.length = 0.0;
	track.seasonal = true;
	return g_Settings[client].seasonalMusic && g_Settings[client].volume > 0.0
		&& GetFeatureStatus(FeatureType_Native, "TitanSeasonal_SpawnMusic") == FeatureStatus_Available
		&& TitanSeasonal_SpawnMusic(track.sound, sizeof(track.sound), track.title, sizeof(track.title), track.intro, sizeof(track.intro));
}

/** Alive, with their body in a spawn room of their team (or of any team) now. */
bool SpawnMusic_InOwnSpawn(int client)
{
	int team = GetClientTeam(client);
	if (team <= 1 || !IsPlayerAlive(client))
	{
		return false;
	}
	float pos[3];
	float mins[3];
	float maxs[3];
	GetClientAbsOrigin(client, pos);
	GetClientMins(client, mins);
	GetClientMaxs(client, maxs);
	for (int i = 0; i < g_iSpawnRoomCount; i++)
	{
		int room = EntRefToEntIndex(g_iSpawnRooms[i]);
		if (room == INVALID_ENT_REFERENCE)
		{
			continue;
		}
		int owner = GetEntProp(room, Prop_Data, "m_iTeamNum");
		if (owner != 0 && owner != team)
		{
			continue;
		}
		TR_ClipRayHullToEntity(pos, pos, mins, maxs, MASK_ALL, room);
		if (TR_StartSolid() || TR_DidHit())
		{
			return true;
		}
	}
	return false;
}

/**
 * Notes that a player is in the music's place now. After longer away than a
 * short step out it is a new visit, so the track is announced again (#1641).
 */
void Music_Visit(float &inside, char[] shown)
{
	float now = GetGameTime();
	if (now - inside > MUSIC_VISIT_SECONDS)
	{
		shown[0] = '\0';
	}
	inside = now;
}

/** The first starts and stops of a map, by user id: proof without names. */
static void SpawnMusic_Log(int client, const char[] what)
{
	if (g_iSpawnMusicLogs < SPAWNMUSIC_LOG_LINES)
	{
		g_iSpawnMusicLogs++;
		LogMessage("Spawn music %s for #%d: %s", what, GetClientUserId(client), g_sSpawnMusicPlaying[client]);
	}
}

static float SpawnMusic_Volume(int client)
{
	return g_fSpawnMusicVolume[client] * (g_bSpawnMusicSeasonal[client] ? SPAWNMUSIC_SEASONAL_VOLUME : 1.0);
}

/** Starts or stops the music to match where the player is. */
void SpawnMusic_Update(int client)
{
	if (!Effects_IsHuman(client))
	{
		return;
	}
	bool inSpawn = SpawnMusic_InOwnSpawn(client);
	if (inSpawn)
	{
		Music_Visit(g_fSpawnMusicInside[client], g_sSpawnMusicShown[client]);
	}
	SpawnMusicTrack track;
	if (!inSpawn || UpgradeMusic_IsPlaying(client) || RoundStart_IsPlaying(client) || !SpawnMusic_Track(client, track))
	{
		if (inSpawn)
		{
			SpawnMusic_Stop(client);
		}
		else
		{
			SpawnMusic_Stop(client, "stopped (left spawn)");
		}
		return;
	}
	if (g_sSpawnMusicPlaying[client][0] != '\0')
	{
		return;
	}
	strcopy(g_sSpawnMusicPlaying[client], sizeof(g_sSpawnMusicPlaying[]), track.sound);
	g_fSpawnMusicVolume[client] = g_Settings[client].volume;
	g_bSpawnMusicSeasonal[client] = track.seasonal;
	if (!StrEqual(g_sSpawnMusicShown[client], track.sound))
	{
		strcopy(g_sSpawnMusicShown[client], sizeof(g_sSpawnMusicShown[]), track.sound);
		SpawnMusic_Announce(client, track);
		if (track.intro[0] != '\0')
		{
			Sound_Precache(track.intro);
			EmitSoundToClient(client, track.intro, client, SNDCHAN_AUTO, _, _, SpawnMusic_Volume(client), 100);
		}
	}
	SpawnMusic_Play(client);
	SpawnMusic_Log(client, "started");
	if (track.length > 0.0)
	{
		g_hSpawnMusicTimer[client] = CreateTimer(track.length, Timer_SpawnMusicLoop, GetClientUserId(client), TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

static void SpawnMusic_Announce(int client, SpawnMusicTrack track)
{
	char message[256];
	if (track.seasonal)
	{
		Format(message, sizeof(message), "%sNow Playing: %s from TF2. Turn seasonal music off in !settings, Sounds.", C_WHITE, track.title);
	}
	else
	{
		char color[16];
		TitanItems_RarityColor(g_sSpawnMusicQuality[client], color, sizeof(color));
		Titan_RemoveHexColors(track.title, sizeof(track.title));
		Format(message, sizeof(message), "%sNow Playing: \x07%s%s", C_WHITE, color, track.title);
	}
	Effects_PrintItemMessage(client, message);
}

static void SpawnMusic_Play(int client)
{
	Sound_Precache(g_sSpawnMusicPlaying[client]);
	EmitSoundToClient(client, g_sSpawnMusicPlaying[client], client, SNDCHAN_SPAWNMUSIC, _, _, SpawnMusic_Volume(client), 100);
}

public Action Timer_SpawnMusicLoop(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || g_hSpawnMusicTimer[client] != timer || g_sSpawnMusicPlaying[client][0] == '\0')
	{
		return Plugin_Stop;
	}
	SpawnMusic_Play(client);
	return Plugin_Continue;
}

/**
 * Stops the loop and the playing copies. The pending timer is not killed (see
 * Dispenser_Stop, #50): a timer that no longer owns its slot stops itself.
 */
void SpawnMusic_Stop(int client, const char[] why = "stopped")
{
	if (client < 1 || client > MaxClients)
	{
		return;
	}
	g_hSpawnMusicTimer[client] = null;
	if (g_sSpawnMusicPlaying[client][0] != '\0' && IsClientInGame(client))
	{
		for (int i = 0; i < SPAWNMUSIC_STOPS; i++)
		{
			StopSound(client, SNDCHAN_SPAWNMUSIC, g_sSpawnMusicPlaying[client]);
		}
		SpawnMusic_Log(client, why);
	}
	g_sSpawnMusicPlaying[client][0] = '\0';
}

void SpawnMusic_StopAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		SpawnMusic_Stop(client);
	}
}

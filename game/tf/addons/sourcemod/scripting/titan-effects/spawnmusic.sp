// titan-effects: spawn music (#305). The equipped Spawn Music item (function
// "<sound>,<loop seconds>", like a dispenser theme) loops for its owner only
// while they are alive in their own team's spawn room (func_respawnroom), and
// stops when they leave it, die, change team, disconnect or the map ends. It
// plays like REM: not at all when the content pack is missing (`mute`), at the
// owner's item volume, and it restarts when the loadout or the settings change.
// It gives way to Upgrade Station Music (upgrademusic.sp, #1448).

#define SPAWNMUSIC_DIR_FORMAT "Titan2.1/Content/Items/78/%s.mp3"
// A stop message silences only one playing copy of a sample (#650): the loop
// timer can start the next copy just before the last one ends, so two.
#define SPAWNMUSIC_STOPS 2
#define SPAWNMUSIC_TEAMS 4

/** Spawn rooms each player touches, by the room's team (0 = any team). */
int g_iSpawnRooms[MAXPLAYERS + 1][SPAWNMUSIC_TEAMS];
/** The sample playing and the volume it was started at; "" = silent. */
char g_sSpawnMusicPlaying[MAXPLAYERS + 1][PLATFORM_MAX_PATH];
float g_fSpawnMusicVolume[MAXPLAYERS + 1];
/** The track last announced this map, so a respawn does not repeat it. */
char g_sSpawnMusicShown[MAXPLAYERS + 1][PLATFORM_MAX_PATH];
Handle g_hSpawnMusicTimer[MAXPLAYERS + 1];

void SpawnMusic_Init()
{
	HookEvent("player_spawn", Event_SpawnMusicSpawn);
	HookEvent("player_death", Event_SpawnMusicDeath);
	HookEvent("player_team", Event_SpawnMusicTeam);
	int room = -1;
	while ((room = FindEntityByClassname(room, "func_respawnroom")) != -1)
	{
		SpawnMusic_HookRoom(room);
	}
}

void SpawnMusic_OnMapStart()
{
	// Map-change timers are gone (TIMER_FLAG_NO_MAPCHANGE); forget their handles.
	for (int client = 1; client <= MaxClients; client++)
	{
		SpawnMusic_Reset(client);
	}
}

void SpawnMusic_Reset(int client)
{
	g_hSpawnMusicTimer[client] = null;
	g_sSpawnMusicPlaying[client][0] = '\0';
	g_sSpawnMusicShown[client][0] = '\0';
	SpawnMusic_ClearRooms(client);
}

/**
 * Forgets the rooms a player touches. Death and team changes clear them, as a
 * dead player may get no end-touch; the respawn in a room touches it again.
 */
static void SpawnMusic_ClearRooms(int client)
{
	for (int team = 0; team < SPAWNMUSIC_TEAMS; team++)
	{
		g_iSpawnRooms[client][team] = 0;
	}
}

void SpawnMusic_OnEntityCreated(int entity, const char[] classname)
{
	if (StrEqual(classname, "func_respawnroom"))
	{
		SpawnMusic_HookRoom(entity);
	}
}

static void SpawnMusic_HookRoom(int room)
{
	SDKHook(room, SDKHook_StartTouchPost, Hook_SpawnMusicEnter);
	SDKHook(room, SDKHook_EndTouchPost, Hook_SpawnMusicLeave);
}

static int SpawnMusic_RoomTeam(int room)
{
	int team = GetEntProp(room, Prop_Data, "m_iTeamNum");
	return team >= 0 && team < SPAWNMUSIC_TEAMS ? team : 0;
}

public void Hook_SpawnMusicEnter(int room, int client)
{
	if (client >= 1 && client <= MaxClients)
	{
		g_iSpawnRooms[client][SpawnMusic_RoomTeam(room)]++;
		SpawnMusic_Update(client);
	}
}

public void Hook_SpawnMusicLeave(int room, int client)
{
	if (client >= 1 && client <= MaxClients)
	{
		int team = SpawnMusic_RoomTeam(room);
		if (g_iSpawnRooms[client][team] > 0)
		{
			g_iSpawnRooms[client][team]--;
		}
		SpawnMusic_Update(client);
	}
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
		SpawnMusic_ClearRooms(client);
		SpawnMusic_Stop(client);
	}
}

public void Event_SpawnMusicTeam(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0)
	{
		SpawnMusic_ClearRooms(client);
		SpawnMusic_Stop(client);
	}
}

/** The loadout or the settings changed: play, restart or stop to match. */
void SpawnMusic_OnLoadoutChanged(int client)
{
	char sound[PLATFORM_MAX_PATH];
	float length;
	if (g_sSpawnMusicPlaying[client][0] != '\0'
		&& (!SpawnMusic_Track(client, sound, sizeof(sound), length)
			|| !StrEqual(sound, g_sSpawnMusicPlaying[client])
			|| g_Settings[client].volume != g_fSpawnMusicVolume[client]))
	{
		SpawnMusic_Stop(client);
	}
	SpawnMusic_Update(client);
}

/**
 * The track to play to `client`: their equipped Spawn Music. A seasonal
 * default for players without one (#162) would be picked here.
 */
static bool SpawnMusic_Track(int client, char[] sound, int maxlen, float &length)
{
	sound[0] = '\0';
	length = 0.0;
	if (g_Settings[client].mute || !Voice_IsSafeName(g_sSpawnMusic[client]))
	{
		return false;
	}
	Format(sound, maxlen, SPAWNMUSIC_DIR_FORMAT, g_sSpawnMusic[client]);
	length = g_fSpawnMusicLength[client];
	return true;
}

static bool SpawnMusic_InOwnSpawn(int client)
{
	int team = GetClientTeam(client);
	return g_iSpawnRooms[client][0] > 0
		|| (team > 0 && team < SPAWNMUSIC_TEAMS && g_iSpawnRooms[client][team] > 0);
}

/** Starts or stops the music to match where the player is. */
void SpawnMusic_Update(int client)
{
	if (!Effects_IsHuman(client))
	{
		return;
	}
	char sound[PLATFORM_MAX_PATH];
	float length;
	bool play = IsPlayerAlive(client) && GetClientTeam(client) > 1 && SpawnMusic_InOwnSpawn(client)
		&& !UpgradeMusic_IsPlaying(client)
		&& SpawnMusic_Track(client, sound, sizeof(sound), length);
	if (!play)
	{
		SpawnMusic_Stop(client);
		return;
	}
	if (g_sSpawnMusicPlaying[client][0] != '\0')
	{
		return;
	}
	strcopy(g_sSpawnMusicPlaying[client], sizeof(g_sSpawnMusicPlaying[]), sound);
	g_fSpawnMusicVolume[client] = g_Settings[client].volume;
	if (!StrEqual(g_sSpawnMusicShown[client], sound))
	{
		strcopy(g_sSpawnMusicShown[client], sizeof(g_sSpawnMusicShown[]), sound);
		char color[16];
		TitanItems_RarityColor(g_sSpawnMusicQuality[client], color, sizeof(color));
		char title[EFFECT_NAME_LEN];
		strcopy(title, sizeof(title), g_sSpawnMusicName[client]);
		Titan_RemoveHexColors(title, sizeof(title));
		char message[256];
		Format(message, sizeof(message), "%sNow Playing: \x07%s%s", C_WHITE, color, title);
		Effects_PrintItemMessage(client, message);
	}
	SpawnMusic_Play(client);
	if (length > 0.0)
	{
		g_hSpawnMusicTimer[client] = CreateTimer(length, Timer_SpawnMusicLoop, GetClientUserId(client), TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

static void SpawnMusic_Play(int client)
{
	Sound_Precache(g_sSpawnMusicPlaying[client]);
	EmitSoundToClient(client, g_sSpawnMusicPlaying[client], client, SNDCHAN_SPAWNMUSIC, _, _, g_fSpawnMusicVolume[client], 100);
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
void SpawnMusic_Stop(int client)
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

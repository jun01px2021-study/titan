// titan-effects: upgrade station music (#1448). The equipped Upgrade Station
// Music item (function "<sound>,<loop seconds>", like spawn music) loops for
// its owner only while they stand in an MvM upgrade station, and stops when
// they leave it, the wave starts, they die, change team, disconnect or the map
// ends. A wave start keeps it quiet until they leave the station and come
// back. Spawn music gives way while it plays (SpawnMusic_Update). It follows
// the same `mute` and volume settings.

#define UPGRADEMUSIC_DIR_FORMAT "Titan2.1/Content/Items/81/%s.mp3"
// TF2's own unused track (game sound "music.mvm_upgrade_machine"): every
// player already has the file, so it plays from the game and never downloads.
#define UPGRADEMUSIC_STOCK "tf_music_upgrade_machine"
#define UPGRADEMUSIC_STOCK_SAMPLE "items/tf_music_upgrade_machine.wav"
// A stop message silences only one playing copy of a sample (#650): the loop
// timer can start the next copy just before the last one ends, so two.
#define UPGRADEMUSIC_STOPS 2
// The game's own "in an upgrade station" flag is read this often. It also
// clears when the station is switched off or the player is moved away.
#define UPGRADEMUSIC_CHECK_SECONDS 0.2

/** The sample playing and the volume it was started at; "" = silent. */
char g_sUpgradeMusicPlaying[MAXPLAYERS + 1][PLATFORM_MAX_PATH];
float g_fUpgradeMusicVolume[MAXPLAYERS + 1];
/** The track announced on this visit, and when they were last in the station. */
char g_sUpgradeMusicShown[MAXPLAYERS + 1][PLATFORM_MAX_PATH];
float g_fUpgradeMusicInside[MAXPLAYERS + 1];
/** The wave started while they were in the station: quiet until they leave it. */
bool g_bUpgradeMusicHeld[MAXPLAYERS + 1];
Handle g_hUpgradeMusicTimer[MAXPLAYERS + 1];

void UpgradeMusic_Init()
{
	HookEvent("mvm_begin_wave", Event_UpgradeMusicWave, EventHookMode_PostNoCopy);
	HookEvent("player_death", Event_UpgradeMusicDeath);
	HookEvent("player_team", Event_UpgradeMusicTeam);
}

void UpgradeMusic_OnMapStart()
{
	// Map-change timers are gone (TIMER_FLAG_NO_MAPCHANGE); forget their handles.
	for (int client = 1; client <= MaxClients; client++)
	{
		UpgradeMusic_Reset(client);
	}
	if (Titan_IsMvM())
	{
		CreateTimer(UPGRADEMUSIC_CHECK_SECONDS, Timer_UpgradeMusicCheck, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

void UpgradeMusic_Reset(int client)
{
	g_hUpgradeMusicTimer[client] = null;
	g_sUpgradeMusicPlaying[client][0] = '\0';
	g_sUpgradeMusicShown[client][0] = '\0';
	g_fUpgradeMusicInside[client] = 0.0;
	g_bUpgradeMusicHeld[client] = false;
}

/** Whether it plays to `client` now (spawn music waits for it). */
bool UpgradeMusic_IsPlaying(int client)
{
	return g_sUpgradeMusicPlaying[client][0] != '\0';
}

public Action Timer_UpgradeMusicCheck(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_sUpgradeMusic[client][0] != '\0' || UpgradeMusic_IsPlaying(client))
		{
			UpgradeMusic_Update(client);
		}
	}
	return Plugin_Continue;
}

public void Event_UpgradeMusicWave(Event event, const char[] name, bool dontBroadcast)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Effects_IsHuman(client) && UpgradeMusic_InStation(client))
		{
			g_bUpgradeMusicHeld[client] = true;
			UpgradeMusic_Update(client);
		}
	}
}

public void Event_UpgradeMusicDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0 && !(event.GetInt("death_flags") & 32)) // not a Dead Ringer feign
	{
		UpgradeMusic_Stop(client);
	}
}

public void Event_UpgradeMusicTeam(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0)
	{
		UpgradeMusic_Stop(client);
	}
}

/** The loadout or the settings changed: play, restart or stop to match. */
void UpgradeMusic_OnLoadoutChanged(int client)
{
	char sound[PLATFORM_MAX_PATH];
	float length;
	if (UpgradeMusic_IsPlaying(client)
		&& (!UpgradeMusic_Track(client, sound, sizeof(sound), length)
			|| !StrEqual(sound, g_sUpgradeMusicPlaying[client])
			|| g_Settings[client].volume != g_fUpgradeMusicVolume[client]))
	{
		UpgradeMusic_Stop(client);
	}
	if (Titan_IsMvM())
	{
		UpgradeMusic_Update(client);
	}
}

/** The track to play to `client`: their equipped Upgrade Station Music. */
static bool UpgradeMusic_Track(int client, char[] sound, int maxlen, float &length)
{
	sound[0] = '\0';
	length = 0.0;
	if (!g_Settings[client].music || g_Settings[client].mute || !Voice_IsSafeName(g_sUpgradeMusic[client]))
	{
		return false;
	}
	if (StrEqual(g_sUpgradeMusic[client], UPGRADEMUSIC_STOCK))
	{
		strcopy(sound, maxlen, UPGRADEMUSIC_STOCK_SAMPLE);
	}
	else
	{
		Format(sound, maxlen, UPGRADEMUSIC_DIR_FORMAT, g_sUpgradeMusic[client]);
	}
	length = g_fUpgradeMusicLength[client];
	return true;
}

static bool UpgradeMusic_InStation(int client)
{
	return IsPlayerAlive(client) && GetClientTeam(client) > 1
		&& GetEntProp(client, Prop_Send, "m_bInUpgradeZone") != 0;
}

/** Starts or stops the music to match where the player is. */
void UpgradeMusic_Update(int client)
{
	if (!Effects_IsHuman(client))
	{
		return;
	}
	bool inStation = UpgradeMusic_InStation(client);
	if (inStation)
	{
		Music_Visit(g_fUpgradeMusicInside[client], g_sUpgradeMusicShown[client]);
	}
	else
	{
		g_bUpgradeMusicHeld[client] = false;
	}
	char sound[PLATFORM_MAX_PATH];
	float length;
	if (!inStation || g_bUpgradeMusicHeld[client] || !UpgradeMusic_Track(client, sound, sizeof(sound), length))
	{
		if (UpgradeMusic_IsPlaying(client))
		{
			UpgradeMusic_Stop(client);
			SpawnMusic_Update(client); // it comes back
		}
		return;
	}
	if (UpgradeMusic_IsPlaying(client))
	{
		return;
	}
	strcopy(g_sUpgradeMusicPlaying[client], sizeof(g_sUpgradeMusicPlaying[]), sound);
	g_fUpgradeMusicVolume[client] = g_Settings[client].volume;
	SpawnMusic_Update(client); // it gives way
	if (!StrEqual(g_sUpgradeMusicShown[client], sound))
	{
		strcopy(g_sUpgradeMusicShown[client], sizeof(g_sUpgradeMusicShown[]), sound);
		char color[16];
		TitanItems_RarityColor(g_sUpgradeMusicQuality[client], color, sizeof(color));
		char title[EFFECT_NAME_LEN];
		strcopy(title, sizeof(title), g_sUpgradeMusicName[client]);
		Titan_RemoveHexColors(title, sizeof(title));
		char message[256];
		Format(message, sizeof(message), "%sNow Playing: \x07%s%s", C_WHITE, color, title);
		Effects_PrintItemMessage(client, message);
	}
	UpgradeMusic_Play(client);
	if (length > 0.0)
	{
		g_hUpgradeMusicTimer[client] = CreateTimer(length, Timer_UpgradeMusicLoop, GetClientUserId(client), TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

static void UpgradeMusic_Play(int client)
{
	Sound_Precache(g_sUpgradeMusicPlaying[client]);
	EmitSoundToClient(client, g_sUpgradeMusicPlaying[client], client, SNDCHAN_UPGRADEMUSIC, _, _, g_fUpgradeMusicVolume[client], 100);
}

public Action Timer_UpgradeMusicLoop(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || g_hUpgradeMusicTimer[client] != timer || !UpgradeMusic_IsPlaying(client))
	{
		return Plugin_Stop;
	}
	UpgradeMusic_Play(client);
	return Plugin_Continue;
}

/**
 * Stops the loop and the playing copies; spawn music is not resumed here, as a
 * dying player still counts as alive. The pending timer is not killed (see
 * Dispenser_Stop, #50): a timer that no longer owns its slot stops itself.
 */
void UpgradeMusic_Stop(int client)
{
	if (client < 1 || client > MaxClients)
	{
		return;
	}
	g_hUpgradeMusicTimer[client] = null;
	if (UpgradeMusic_IsPlaying(client) && IsClientInGame(client))
	{
		for (int i = 0; i < UPGRADEMUSIC_STOPS; i++)
		{
			StopSound(client, SNDCHAN_UPGRADEMUSIC, g_sUpgradeMusicPlaying[client]);
		}
	}
	g_sUpgradeMusicPlaying[client][0] = '\0';
}

void UpgradeMusic_StopAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		UpgradeMusic_Stop(client);
	}
}

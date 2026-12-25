// titan-spyops: state and small helpers shared by the modules. Teams are 0 (RED) and 1 (BLU) here.

#define SPY_NAME "Operation Hollow Crate"
#define SPY_TICK 0.5
#define SPY_READ_SECONDS 25  // the longest wait for titan/spots to learn where players can walk
#define SPY_COUNTDOWN 6      // seconds between the announcement and the start
#define SPY_EMPTY_SECONDS 60 // nobody on RED or BLU this long: called off
#define SPY_MARK_TICKS 8     // the markers are sent again this often: for who joins, and they go by themselves

#define SPY_SOUND_START "ui/quest_alert.wav"
#define SPY_SOUND_LINE "ui/quest_status_tick_novice.wav"
#define SPY_SOUND_HEARD "ui/quest_status_tick_novice_complete.wav"
#define SPY_SOUND_WON "ui/scored.wav"

enum SpyPhase
{
	SpyPhase_Off = 0,
	SpyPhase_Asking, // waits for the answer of titan-missions, then for the map to be read; nobody is told yet
	SpyPhase_Count,  // announced
	SpyPhase_Live,
}

SpyPhase g_Phase = SpyPhase_Off;
bool g_bTest;      // sm_spyops test: nothing is sent and nothing is paid
bool g_bMapPaid;   // an operation was won and paid on this map already
bool g_bSpotsRead; // titan/spots is ready for this map
int g_iTimeLeft;   // seconds of the countdown, then of the bomb
SpyStage g_Stage[2];
bool g_bWire[2];             // the clockmaker told them
int g_iHelp[MAXPLAYERS + 1]; // half seconds of help for the team they are on

ConVar g_cvTime;
ConVar g_cvMinPlayers;

void Globals_Init()
{
	g_cvTime = CreateConVar("titan_spyops_time", "360", "Seconds until the bomb of a spy operation goes off (sm_spyops)", _, true, 180.0, true, 1200.0);
	g_cvMinPlayers = CreateConVar("titan_spyops_min_players", "4", "People on RED and BLU that a spy operation with rewards needs, bots do not count (sm_spyops)", _, true, 2.0, true, 32.0);
}

/** 0 RED, 1 BLU, below 0 neither. */
int Spy_Team(int client)
{
	return Titan_IsValidClient(client) ? GetClientTeam(client) - view_as<int>(TFTeam_Red) : -1;
}

/** A person (no bot) who is in the game. */
bool Spy_IsPerson(int client)
{
	return Titan_IsValidClient(client) && !IsFakeClient(client);
}

/** A person on RED or BLU. */
bool Spy_Plays(int client)
{
	return Spy_IsPerson(client) && Spy_Team(client) >= 0;
}

int Spy_CountPeople(int team)
{
	int count = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		count += Spy_Plays(i) && Spy_Team(i) == team ? 1 : 0;
	}
	return count;
}

void Spy_Sound(int team, const char[] sound)
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Spy_IsPerson(i) && (team == -1 || Spy_Team(i) == team))
		{
			EmitSoundToClient(i, sound);
		}
	}
}

/** A stock model or the bomb that stands there and blocks nobody. INVALID_ENT_REFERENCE when it could not be made. */
int Spy_Prop(const char[] model, const char[] sequence, const char[] color, const float at[3], float yaw)
{
	if (!Titan_CanSpawnEntity())
	{
		return INVALID_ENT_REFERENCE;
	}
	int prop = CreateEntityByName("prop_dynamic_override");
	if (prop <= MaxClients)
	{
		return INVALID_ENT_REFERENCE;
	}
	DispatchKeyValue(prop, "targetname", "titan_spyops");
	DispatchKeyValue(prop, "model", model);
	DispatchKeyValue(prop, "solid", "0");
	DispatchKeyValue(prop, "rendercolor", color);
	if (sequence[0] != '\0')
	{
		DispatchKeyValue(prop, "DefaultAnim", sequence);
	}
	float angles[3];
	angles[1] = yaw;
	TeleportEntity(prop, at, angles, NULL_VECTOR);
	if (!DispatchSpawn(prop))
	{
		RemoveEntity(prop);
		return INVALID_ENT_REFERENCE;
	}
	return EntIndexToEntRef(prop);
}

void Spy_RemoveProp(int &ref)
{
	int prop = EntRefToEntIndex(ref);
	ref = INVALID_ENT_REFERENCE;
	if (prop != INVALID_ENT_REFERENCE && prop > MaxClients)
	{
		RemoveEntity(prop);
	}
}

/** A marker in the world for one person; the same `id` again moves it. */
void Spy_Mark(int client, int id, const float at[3], float height, const char[] text)
{
	Event event = CreateEvent("show_annotation", true);
	if (event == null)
	{
		return;
	}
	event.SetFloat("worldPosX", at[0]);
	event.SetFloat("worldPosY", at[1]);
	event.SetFloat("worldPosZ", at[2] + height);
	event.SetInt("id", id);
	event.SetInt("follow_entindex", 0);
	event.SetFloat("lifetime", float(SPY_MARK_TICKS) * SPY_TICK + 1.0);
	event.SetInt("visibilityBitfield", 1 << (client & 31));
	event.SetBool("show_distance", true);
	event.SetString("text", text);
	event.SetString("play_sound", "misc/null.wav");
	event.FireToClient(client);
	event.Cancel(); // FireToClient does not free it
}

void Spy_Unmark(int client, int id)
{
	Event event = CreateEvent("hide_annotation", true);
	if (event != null)
	{
		event.SetInt("id", id);
		event.FireToClient(client);
		event.Cancel();
	}
}

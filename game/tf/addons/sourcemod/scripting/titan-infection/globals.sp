// titan-infection: state shared by the modules.

#define INF_TEAM_HUMANS 2   // RED
#define INF_TEAM_INFECTED 3 // BLU
#define INF_TYPE_INFECTION "Zombie Infection" // sm_servertype: "Zombie" is what the XP and law hooks look for
#define INF_TYPE_ESCAPE "Zombie Escape"       // (configs/titan/modes/zombie-mod.ini lists both)
#define INF_PREPARE_SECONDS 15
#define INF_EMPTY_SECONDS 300 // no people on the server (bots do not count): the mode ends by itself

enum InfectionPhase
{
	InfectionPhase_Off = 0,
	InfectionPhase_Prepare, // everybody is human, the first infected are picked soon
	InfectionPhase_Live,
	InfectionPhase_Over,    // won, the game's own round end is on
}

InfectionKind g_Kind = InfectionKind_None; // None: the plugin is off
InfectionPhase g_Phase = InfectionPhase_Off;
InfectionRole g_Role[MAXPLAYERS + 1];
bool g_bFirst[MAXPLAYERS + 1];    // one of the first infected of this round
bool g_bWasFirst[MAXPLAYERS + 1]; // was picked before: others go first
int g_iDeadFor[MAXPLAYERS + 1];   // seconds dead
int g_iCampFor[MAXPLAYERS + 1];   // seconds in a spawn room

int g_iCountdown; // seconds until the first infected are picked
int g_iTimeLeft;  // seconds left in the round
bool g_bSpotsRead; // titan/spots is ready for this map

ConVar g_cvRoundTime;
ConVar g_cvRatio;

void Globals_Init()
{
	g_cvRoundTime = CreateConVar("titan_infection_round_time", "420", "Seconds a round of the zombie modes lasts (sm_infection)", _, true, 120.0, true, 1200.0);
	g_cvRatio = CreateConVar("titan_infection_ratio", "8", "The zombie modes start with one infected for this many players (sm_infection)", _, true, 2.0, true, 32.0);
}

void Globals_ResetClient(int client)
{
	g_Role[client] = InfectionRole_None;
	g_bFirst[client] = false;
	g_bWasFirst[client] = false;
	g_iDeadFor[client] = 0;
	g_iCampFor[client] = 0;
	Look_Forget(client);
}

/** On RED or BLU, with a class picked: somebody who plays. Bots play too. */
bool Inf_Plays(int client)
{
	return Titan_IsValidClient(client) && GetClientTeam(client) >= INF_TEAM_HUMANS && TF2_GetPlayerClass(client) != TFClass_Unknown;
}

bool Inf_IsHuman(int client)
{
	return g_Role[client] == InfectionRole_Human || g_Role[client] == InfectionRole_Scientist;
}

/** A human or scientist who is alive. */
bool Inf_IsLivingHuman(int client)
{
	return Inf_IsHuman(client) && Inf_Plays(client) && IsPlayerAlive(client);
}

int Inf_CountHumans()
{
	int count = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		count += Inf_IsLivingHuman(i) ? 1 : 0;
	}
	return count;
}

int Inf_CountInfected()
{
	int count = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		count += g_Role[i] == InfectionRole_Infected && Inf_Plays(i) ? 1 : 0;
	}
	return count;
}

int Inf_CountPlayers()
{
	int count = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		count += Inf_Plays(i) ? 1 : 0;
	}
	return count;
}

void Inf_Sound(const char[] sound)
{
	EmitSoundToAll(sound);
}

/** A marker in the world for one player (bots see none); the same `id` again moves it. */
void Inf_Mark(int client, int id, const float at[3], float height, float lifetime, const char[] text)
{
	if (IsFakeClient(client))
	{
		return;
	}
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
	event.SetFloat("lifetime", lifetime);
	event.SetInt("visibilityBitfield", 1 << (client & 31));
	event.SetBool("show_distance", true);
	event.SetString("text", text);
	event.SetString("play_sound", "misc/null.wav");
	event.FireToClient(client);
	event.Cancel(); // FireToClient does not free it
}

void Inf_Unmark(int client, int id)
{
	if (IsFakeClient(client))
	{
		return;
	}
	Event event = CreateEvent("hide_annotation", true);
	if (event != null)
	{
		event.SetInt("id", id);
		event.FireToClient(client);
		event.Cancel();
	}
}

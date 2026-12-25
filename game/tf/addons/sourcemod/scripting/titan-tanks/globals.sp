// titan-tanks: state shared by the modules.

#define TANKS_RED 2
#define TANKS_BLU 3
#define TANKS_SCALE 0.45          // of the MvM Tank: about 63 wide, 112 long and 81 high, as high as a player's hull
#define TANKS_SPEED 200.0         // units a second; a Heavy walks 230
#define TANKS_TICK 0.25           // seconds
#define TANKS_EMPTY_TICKS 1200    // 5 minutes without people (bots do not count): the mode ends by itself

bool g_bOn;                       // the mode runs
bool g_bLive;                     // no round is won: players are tanks now
bool g_bTank[MAXPLAYERS + 1];     // is a tank (tank.sp)
float g_flReadyAt[MAXPLAYERS + 1]; // game time his cannon is loaded
int g_iWrecks[4];                 // enemy tanks wrecked this round, by team

ConVar g_cvHealth;
ConVar g_cvReload;
ConVar g_cvWrecks;

void Globals_Init()
{
	g_cvHealth = CreateConVar("titan_tanks_health", "600", "Health of a tank in tank battles (sm_tanks)", _, true, 100.0, true, 5000.0);
	g_cvReload = CreateConVar("titan_tanks_reload", "2.5", "Seconds a tank needs to load its cannon (sm_tanks)", _, true, 1.0, true, 10.0);
	g_cvWrecks = CreateConVar("titan_tanks_wrecks", "30", "Enemy tanks a team has to wreck to win the round, 0 for the goal of the map only (sm_tanks)", _, true, 0.0, true, 200.0);
}

/** On RED or BLU with a class and alive: somebody who should be a tank. Bots too. */
bool Tanks_Plays(int client)
{
	return Titan_IsValidClient(client) && GetClientTeam(client) >= TANKS_RED
		&& TF2_GetPlayerClass(client) != TFClass_Unknown && IsPlayerAlive(client);
}

int Tanks_Count(int team)
{
	int count = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		count += g_bTank[i] && IsClientInGame(i) && GetClientTeam(i) == team ? 1 : 0;
	}
	return count;
}

// Test plugin for pets-walk.sh (titantf/titan#1378): do pets walk stairs, and do they stay down when their owner is
// in the air. Never on a live server.
//
// The bots are owners who stand still. The ways up are found on the nav mesh: from an area always to the neighbour
// that is highest, as long as it goes up. The floor along it says if that is stairs, a ramp or has a ledge. A trial puts
// the owner and a new pet at one end, then the owner at the other end, and watches the pet on every tick. A jump
// throws the owner up as a rocket does.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#include <cbasenpc>

#define PETS      "pets_tf2.smx"
#define SETTLE    1.0    // seconds before the owner goes
#define PATIENCE  9.0    // the pet must be there by then
#define STOPPED   0.6    // not 20 units further in this time: a stop
#define TURN      0.25   // seconds in which it can turn round (720 degrees a second)
#define OPEN      700.0  // free height for a jump
#define PER_FRAME 40     // starts looked at in one frame

enum { Way_Stairs, Way_Ramp, Way_Ledge, Way_Count };
enum { Do_Nothing, Do_Wait, Do_Settle, Do_Go };
enum { Kind_Other = 3 }; // Test_Pet: a ground pet that does not walk

enum struct Way
{
	float low[3];
	float high[3];
	int kind;
}

enum struct Trial
{
	int step;       // Do_*
	int number;     // of this bot, from 0
	bool jump;
	bool down;
	int way;
	int kind;       // of pet
	int type;
	float since;    // this step
	float goal[3];
	float from[3];  // the pet when it last got further
	float fromTime;
	float last[3];  // the pet a tick ago
	int ticks;
	int moving;
	bool begun;     // on its way: the wait before it is no stop
	float delay;    // that wait
	int stops;
	float longest;
	int puts;       // moved more than 100 units in one tick
	int flew;       // ticks that it was not the walking entity
	int sunk;       // ticks under the floor, from the second in a row: the pet is put right one tick after it moved
	bool under;     // on the tick before
	int up;         // ticks more than 24 units over it
	float highest;  // over the floor
	float start;    // its height at the start
	float rise;     // over that, while its owner is in the air
	int aside;      // ticks that it went where it did not look, once it had TURN seconds
	float went;     // when it last moved
	float goes;     // since when it moves
	float landed;   // when the owner stood again after a jump
	float peak;     // how high the owner was
}

char g_sWays[Way_Count][] = { "stairs", "ramp", "ledge" };
char g_sKinds[][] = { "small", "middle", "big", "other" };
ArrayList g_hWays, g_hSpots, g_hStarts;
int g_iLook, g_iFound[Way_Count], g_iWanted[Way_Count] = { 10, 4, 2 };
int g_iBots, g_iBot[MAXPLAYERS + 1];
int g_iRounds, g_iJumps;
bool g_bRuns, g_bRound;
Trial g_Trial[MAXPLAYERS + 1];
char g_sBuild[16];

public Plugin myinfo = { name = "Pets walk test", author = "titan.tf", description = "CI only", version = "1", url = "https://titan.tf" };

public void OnPluginStart()
{
	g_hWays = new ArrayList(sizeof(Way));
	g_hSpots = new ArrayList(3);
	g_hStarts = new ArrayList();
	RegServerCmd("pw_look", Command_Look);
	RegServerCmd("pw_run", Command_Run);
	HookEvent("teamplay_round_start", Event_Round, EventHookMode_PostNoCopy);
	LogMessage("PW loaded");
}

public void OnMapStart()
{
	g_bRuns = false;
	g_bRound = false;
	g_hWays.Clear();
	g_hSpots.Clear();
	g_hStarts.Clear();
}

public void OnClientPutInServer(int client)
{
	SDKHook(client, SDKHook_OnTakeDamage, OnDamage);
}

Action OnDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	damage = 0.0;
	return Plugin_Changed;
}

void Event_Round(Event event, const char[] name, bool dontBroadcast)
{
	LogMessage("PW round, %d bots", GetClientCount());
	g_bRound = true;
	if (!g_bRuns)
	{
		return;
	}
	// A new round puts everyone in their spawn room: these trials start again.
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_Trial[client].step != Do_Nothing && IsClientInGame(client))
		{
			g_Trial[client].step = Do_Wait;
			CreateTimer(3.0, Timer_Again, client, TIMER_FLAG_NO_MAPCHANGE);
		}
	}
}

Action Timer_Again(Handle timer, int client)
{
	if (g_bRuns && IsClientInGame(client) && g_Trial[client].step == Do_Wait)
	{
		StopClock();
		g_Trial[client].number--;
		Next(client);
	}
	return Plugin_Stop;
}

/** No round end while the pets walk. */
void StopClock()
{
	int timer = -1;
	while ((timer = FindEntityByClassname(timer, "team_round_timer")) != -1)
	{
		AcceptEntityInput(timer, "Pause");
	}
}

public Action OnPlayerRunCmd(int client, int &buttons, int &impulse, float vel[3], float angles[3], int &weapon)
{
	buttons = 0;
	impulse = 0;
	weapon = 0;
	vel[0] = 0.0;
	vel[1] = 0.0;
	vel[2] = 0.0;
	return Plugin_Changed;
}

bool Filter_Map(int entity, int mask)
{
	if (entity == 0)
	{
		return true;
	}
	if (entity <= MaxClients)
	{
		return false;
	}
	char name[32];
	GetEntityClassname(entity, name, sizeof(name));
	return (StrContains(name, "func_") == 0 || StrContains(name, "prop_") == 0) && StrContains(name, "respawnroom") == -1 && !IsPet(entity);
}

bool IsPet(int entity)
{
	char name[32];
	GetEntPropString(entity, Prop_Data, "m_iName", name, sizeof(name));
	return StrEqual(name, "tf2_pet");
}

#include "pets-walk/ways.inc"
#include "pets-walk/trials.inc"

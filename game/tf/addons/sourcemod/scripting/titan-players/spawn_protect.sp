// titan-players: protection in the spawn room (#171). From the spawn on a player
// takes no damage until the first key or turn of the view, and an AFK player
// (idle.sp) stays protected. It ends with that input, with an attack key held
// down, on leaving the spawn room and when the server plays for them (#1417).
// Normal modes only, not on achievement maps or an idle server (#1530).

#define SPAWNPROTECT_ATTACK (IN_ATTACK | IN_ATTACK2 | IN_ATTACK3)
#define SPAWNPROTECT_NONE 0
#define SPAWNPROTECT_ALL 2       // DAMAGE_YES
#define SPAWNPROTECT_DELAY 0.2   // the spawn room touches the player a moment after the spawn

static int g_iSpawnRoom[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... }; // the room entered last
static bool g_bSpawnProtected[MAXPLAYERS + 1];
static bool g_bSpawnInput[MAXPLAYERS + 1];   // a key or a turn of the view since the spawn
static float g_flSpawnedAt[MAXPLAYERS + 1];
static bool g_bSpawnProtectLogged;

void SpawnProtect_Init()
{
	HookEvent("player_spawn", Event_SpawnProtect, EventHookMode_Post);
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "func_respawnroom")) != -1)
	{
		SpawnProtect_HookRoom(entity);
	}
	LogMessage("titan-players: spawn rooms protect a player until the first key or mouse move (#171)");
}

void SpawnProtect_OnMapStart()
{
	g_bSpawnProtectLogged = false;
}

void SpawnProtect_Reset(int client)
{
	g_iSpawnRoom[client] = INVALID_ENT_REFERENCE;
	g_bSpawnProtected[client] = false;
	g_bSpawnInput[client] = false;
}

public void OnEntityCreated(int entity, const char[] classname)
{
	if (StrEqual(classname, "func_respawnroom"))
	{
		SDKHook(entity, SDKHook_SpawnPost, Hook_SpawnRoomSpawned);
	}
}

public void Hook_SpawnRoomSpawned(int entity)
{
	SpawnProtect_HookRoom(entity);
}

static void SpawnProtect_HookRoom(int entity)
{
	SDKHook(entity, SDKHook_StartTouchPost, Hook_SpawnRoomEnter);
	SDKHook(entity, SDKHook_EndTouchPost, Hook_SpawnRoomLeave);
}

public void Hook_SpawnRoomEnter(int entity, int other)
{
	if (other > 0 && other <= MaxClients)
	{
		g_iSpawnRoom[other] = EntIndexToEntRef(entity);
	}
}

public void Hook_SpawnRoomLeave(int entity, int other)
{
	// Rooms can overlap: leaving the first one is not leaving the spawn.
	if (other > 0 && other <= MaxClients && g_iSpawnRoom[other] == EntIndexToEntRef(entity))
	{
		g_iSpawnRoom[other] = INVALID_ENT_REFERENCE;
		SpawnProtect_End(other); // pushed out
	}
}

/** Achievement maps and idle servers (`titan_idle 1`) are for fighting and farming: no protection there (#1530). */
static bool SpawnProtect_MapHasIt()
{
	ConVar idle = FindConVar("titan_idle");
	if (idle != null && idle.BoolValue)
	{
		return false;
	}
	char map[PLATFORM_MAX_PATH], title[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	GetMapDisplayName(map, title, sizeof(title)); // a workshop map without its folder and number
	return StrContains(title, "achievement_", false) != 0;
}

/** Protects the player when the rules allow it (idle_pure.sp). */
void SpawnProtect_Try(int client)
{
	if (g_bSpawnProtected[client] || !IsPlayerAlive(client)
		|| !SpawnProtect_May(g_iSpawnRoom[client] != INVALID_ENT_REFERENCE,
			Players_IsNormalMode() && SpawnProtect_MapHasIt(), TitanAutoplay_Is(client),
			(GetClientButtons(client) & SPAWNPROTECT_ATTACK) != 0, Idle_IsAway(client), g_bSpawnInput[client])
		|| GetEntProp(client, Prop_Data, "m_takedamage", 1) != SPAWNPROTECT_ALL) // somebody else's god mode
	{
		return;
	}
	g_bSpawnProtected[client] = true;
	SetEntProp(client, Prop_Data, "m_takedamage", SPAWNPROTECT_NONE, 1);
}

/** Ends our own protection; never another plugin's god mode. */
void SpawnProtect_End(int client)
{
	if (!g_bSpawnProtected[client])
	{
		return;
	}
	g_bSpawnProtected[client] = false;
	if (!IsClientInGame(client) || !IsPlayerAlive(client))
	{
		return;
	}
	SetEntProp(client, Prop_Data, "m_takedamage", SPAWNPROTECT_ALL, 1);
	if (!g_bSpawnProtectLogged)
	{
		g_bSpawnProtectLogged = true; // once per map: the proof that it ends
		LogMessage("titan-players: spawn protection of %L ended %.1f s after the spawn (#171)",
			client, GetGameTime() - g_flSpawnedAt[client]);
	}
}

public void Event_SpawnProtect(Event event, const char[] name, bool dontBroadcast)
{
	int userid = event.GetInt("userid");
	int client = GetClientOfUserId(userid);
	if (client > 0 && Players_IsHuman(client))
	{
		// The game itself makes a spawning player vulnerable again.
		g_bSpawnProtected[client] = false;
		g_bSpawnInput[client] = false;
		g_flSpawnedAt[client] = GetGameTime();
		CreateTimer(SPAWNPROTECT_DELAY, Timer_SpawnProtect, userid, TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Timer_SpawnProtect(Handle timer, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client > 0 && Players_IsHuman(client))
	{
		SpawnProtect_Try(client);
	}
	return Plugin_Stop;
}

/** Every command of a player (OnPlayerRunCmdPost in idle.sp). */
void SpawnProtect_OnInput(int client, int buttons, bool turned)
{
	if (g_bSpawnInput[client] && !g_bSpawnProtected[client])
	{
		return;
	}
	bool any = buttons != 0 || turned;
	g_bSpawnInput[client] = g_bSpawnInput[client] || any;
	if (g_bSpawnProtected[client]
		&& SpawnProtect_Ends(any, (buttons & SPAWNPROTECT_ATTACK) != 0, Idle_IsManual(client)))
	{
		SpawnProtect_End(client);
	}
}

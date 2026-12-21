// titan-mvm: readying up for players between waves. A defender the idle
// system counts as AFK (the same rule as the AFK sprite, #918) is readied up
// so the wave waits only on the active players, and gets their own ready state
// back when they return (#1154). In Fast mode (fast.sp, #1150) everyone is
// readied up a short while after the setup starts. Nothing happens while every
// defender is AFK, so no empty wave starts.

#define READY_LIBRARY_IDLE "idlesystem"
/** Seconds of setup before Fast mode readies everyone: the first wave, then the others. */
#define READY_FAST_FIRST 30.0
#define READY_FAST_NEXT 10.0

static ConVar g_cvReadyAfk;
bool g_bReadyIdle;                           // idlesystem is loaded
static bool g_bReadyAuto[MAXPLAYERS + 1];   // readied up here while AFK
static float g_fReadySetupAt;                // game time the setup was first seen; 0: a wave runs
static bool g_bReadyFastDone;                // Fast mode readied this setup

void Ready_Init()
{
	g_cvReadyAfk = CreateConVar("titan_mvm_afk_ready", "1",
		"Ready up AFK defenders between waves so the wave waits only on active players", _, true, 0.0, true, 1.0);
	g_bReadyIdle = LibraryExists(READY_LIBRARY_IDLE);
	HookEvent("mvm_begin_wave", Event_ReadyWaveStart, EventHookMode_PostNoCopy);
	CreateTimer(1.0, Timer_Ready, _, TIMER_REPEAT);
}

void Ready_OnLibrary(const char[] name, bool added)
{
	if (StrEqual(name, READY_LIBRARY_IDLE))
	{
		g_bReadyIdle = added;
	}
}

void Ready_OnDisconnect(int client)
{
	g_bReadyAuto[client] = false;
}

void Ready_OnMapStart()
{
	g_fReadySetupAt = 0.0;
	g_bReadyFastDone = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		g_bReadyAuto[client] = false;
	}
}

public void Event_ReadyWaveStart(Event event, const char[] name, bool dontBroadcast)
{
	Ready_OnMapStart();
}

static bool Ready_IsIdle(int client)
{
	return g_bReadyIdle && IdleSys_IsClientIdle(client);
}

static bool Ready_IsDefender(int client)
{
	return Mvm_IsHuman(client) && GetClientTeam(client) == view_as<int>(TFTeam_Red);
}

static bool Ready_IsReady(int client)
{
	return GameRules_GetProp("m_bPlayerReady", 1, client) != 0;
}

/** The ready-up phase: between waves, players in game. */
static bool Ready_Phase()
{
	return Mvm_Playing() && Mission_BetweenWaves() && GameRules_GetProp("m_bInWaitingForPlayers") == 0;
}

/** Every defender is ready: the wave's countdown runs. */
static bool Ready_CountingDown()
{
	return GameRules_GetPropFloat("m_flRestartRoundTime") > GetGameTime();
}

static void Ready_Set(int client, bool ready)
{
	FakeClientCommand(client, "tournament_player_readystate %d", ready ? 1 : 0);
}

public Action Timer_Ready(Handle timer)
{
	if (!Ready_Phase())
	{
		if (!Mission_BetweenWaves())
		{
			g_fReadySetupAt = 0.0;
			g_bReadyFastDone = false;
		}
		return Plugin_Continue;
	}
	float now = GetGameTime();
	bool fast = Fast_On();
	float wait = Mvm_CurrentWave() <= 1 ? READY_FAST_FIRST : READY_FAST_NEXT;
	if (g_fReadySetupAt <= 0.0)
	{
		g_fReadySetupAt = now;
		if (fast)
		{
			Titan_PrintToChatAll("Fast mode: the wave readies up in %.0f seconds.", wait);
		}
	}
	int active;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Ready_IsDefender(client) && !Ready_IsIdle(client))
		{
			active++;
		}
	}
	if (active == 0)
	{
		return Plugin_Continue;
	}
	if (fast && !g_bReadyFastDone && now - g_fReadySetupAt >= wait)
	{
		g_bReadyFastDone = true;
		Ready_All();
		return Plugin_Continue;
	}
	if (g_cvReadyAfk.BoolValue)
	{
		Ready_Afk();
	}
	return Plugin_Continue;
}

/** Fast mode's countdown ran out: every defender not ready yet is readied up. */
static void Ready_All()
{
	int count;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Ready_IsDefender(client) && !Ready_IsReady(client))
		{
			Ready_Set(client, true);
			count++;
		}
	}
	if (count > 0)
	{
		LogMessage("Fast mode readied up %d defender(s).", count);
		Titan_PrintToChatAll("Fast mode: everyone is ready, the wave starts.");
	}
}

static void Ready_Afk()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Ready_IsDefender(client) || !Ready_IsIdle(client) || Ready_IsReady(client))
		{
			continue;
		}
		// FakeClientCommand runs at once: TF2 may refuse it outside the ready-up, then it is tried again.
		Ready_Set(client, true);
		if (!Ready_IsReady(client))
		{
			continue;
		}
		g_bReadyAuto[client] = true;
		char name[TITAN_CHAT_NAME_BYTES];
		TitanChat_StyledName(client, name, sizeof(name));
		Titan_PrintToChatAll("%s is AFK and was readied up.", name);
	}
}

/** Back from AFK: the ready state readied up here is undone while the wave still waits. */
public void IdleSys_OnClientReturn(int client, int time)
{
	if (!g_bReadyAuto[client])
	{
		return;
	}
	g_bReadyAuto[client] = false;
	if (Ready_IsDefender(client) && Ready_Phase() && !Ready_CountingDown() && Ready_IsReady(client))
	{
		Ready_Set(client, false);
		Titan_PrintToChat(client, "Welcome back: you were readied up while AFK, ready up again when you are set.");
	}
}

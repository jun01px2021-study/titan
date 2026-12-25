// titan-tanks: the events and the tick, only while the mode runs. The map's goal and clocks are TF2's; this only adds
// the win by wrecks, which ends the round in TF2's own way.

static Handle s_hTick;
static int s_iTicks;
static int s_iEmpty;

void Round_Hook()
{
	HookEvent("player_spawn", Round_OnSpawn);
	HookEvent("post_inventory_application", Round_OnInventory);
	HookEvent("player_death", Round_OnDeath);
	HookEvent("teamplay_round_start", Round_OnStart);
	HookEvent("teamplay_round_win", Round_OnWin);
	AddCommandListener(Round_OnTaunt, "taunt");
	AddCommandListener(Round_OnTaunt, "+taunt");
	s_iTicks = 0;
	s_iEmpty = 0;
	s_hTick = CreateTimer(TANKS_TICK, Round_Tick, _, TIMER_REPEAT);
}

void Round_Unhook()
{
	UnhookEvent("player_spawn", Round_OnSpawn);
	UnhookEvent("post_inventory_application", Round_OnInventory);
	UnhookEvent("player_death", Round_OnDeath);
	UnhookEvent("teamplay_round_start", Round_OnStart);
	UnhookEvent("teamplay_round_win", Round_OnWin);
	RemoveCommandListener(Round_OnTaunt, "taunt");
	RemoveCommandListener(Round_OnTaunt, "+taunt");
	delete s_hTick;
}

/** Players are tanks from now on; those who play now at once. */
void Round_Begin()
{
	g_bLive = true;
	g_iWrecks[TANKS_RED] = 0;
	g_iWrecks[TANKS_BLU] = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Tanks_Plays(i))
		{
			Tank_Make(i);
		}
	}
	Look_HideHats();
}

/** Nobody is a tank any more and no shell flies. `giveBack`: the living get their class back. */
void Round_End(bool giveBack)
{
	g_bLive = false;
	for (int i = 1; i <= MaxClients; i++)
	{
		Tank_Remove(i, giveBack);
		Cannon_Clear(i);
	}
}

/** Is a round won or over now? Then the mode waits for the next one. */
bool Round_IsOver()
{
	RoundState state = GameRules_GetRoundState();
	return state == RoundState_TeamWin || state == RoundState_Restart || state == RoundState_GameOver;
}

public void Round_OnSpawn(Event event, const char[] name, bool dontBroadcast)
{
	RequestFrame(Frame_RoundSpawned, event.GetInt("userid")); // TF2 is not done with him yet
}

/** Every spawn is a new tank, also after a change of class or team. */
public void Frame_RoundSpawned(int userid)
{
	int client = GetClientOfUserId(userid);
	if (!g_bLive || !Tanks_Plays(client))
	{
		return;
	}
	Tank_Remove(client, false);
	Tank_Make(client);
}

public void Round_OnInventory(Event event, const char[] name, bool dontBroadcast)
{
	RequestFrame(Frame_RoundInventory, event.GetInt("userid"));
}

/** A resupply gave him his weapons again. */
public void Frame_RoundInventory(int userid)
{
	int client = GetClientOfUserId(userid);
	if (g_bLive && Tanks_Plays(client) && g_bTank[client])
	{
		Tank_Strip(client);
	}
}

public void Round_OnDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client == 0 || !g_bTank[client] || (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER) != 0)
	{
		return;
	}
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (g_bLive && attacker != 0 && attacker != client)
	{
		g_iWrecks[Rules_WreckTeam(GetClientTeam(client), GetClientTeam(attacker))]++; // 0: for nobody
	}
	Tank_Explode(client);
	Tank_Remove(client, false);
}

public void Round_OnStart(Event event, const char[] name, bool dontBroadcast)
{
	RequestFrame(Frame_RoundStarted);
}

public void Frame_RoundStarted()
{
	if (g_bOn)
	{
		Server_ClearBuildings();
		Round_Begin();
	}
}

/** The winners get their class and weapons for the end of the round, as in every other game. */
public void Round_OnWin(Event event, const char[] name, bool dontBroadcast)
{
	Hud_Clear();
	Round_End(true);
}

/** A tank does not taunt: the player would stand still in it, with the camera of the taunt. */
public Action Round_OnTaunt(int client, const char[] command, int args)
{
	return client >= 1 && client <= MaxClients && g_bTank[client] ? Plugin_Handled : Plugin_Continue;
}

public Action Round_Tick(Handle timer)
{
	s_iTicks++;
	if (Round_CountEmpty())
	{
		RequestFrame(Frame_ControlEmpty); // not here: stopping ends this timer
		return Plugin_Continue;
	}
	if (!g_bLive)
	{
		return Plugin_Continue;
	}
	bool check = s_iTicks % 8 == 0; // every 2 seconds
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!Tanks_Plays(i))
		{
			Tank_Remove(i, false); // left his team without a death that TF2 told us about
			continue;
		}
		if (!g_bTank[i])
		{
			Tank_Make(i);
		}
		else if (check)
		{
			Tank_Check(i);
		}
		Look_Roll(i);
		Cannon_Think(i);
	}
	if (check)
	{
		Look_HideHats();
	}
	if (s_iTicks % 2 == 0)
	{
		Hud_Draw();
	}
	int winner = Rules_Winner(g_iWrecks[TANKS_RED], g_iWrecks[TANKS_BLU], g_cvWrecks.IntValue);
	if (winner != 0 && GameRules_GetRoundState() == RoundState_RoundRunning)
	{
		Round_Win(winner);
	}
	return Plugin_Continue;
}

/** True once when nobody but bots was here for TANKS_EMPTY_TICKS. */
static bool Round_CountEmpty()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Titan_IsValidClient(i, false))
		{
			s_iEmpty = 0;
			return false;
		}
	}
	return ++s_iEmpty == TANKS_EMPTY_TICKS;
}

/** The game's own round win, so the round pays and the map resets as always. */
static void Round_Win(int team)
{
	int entity = CreateEntityByName("game_round_win");
	if (entity == -1)
	{
		return; // tried again with the next tick
	}
	char number[4];
	IntToString(team, number, sizeof(number));
	DispatchKeyValue(entity, "TeamNum", number);
	DispatchKeyValue(entity, "force_map_reset", "1");
	DispatchSpawn(entity);
	SetVariantInt(team);
	AcceptEntityInput(entity, "SetTeam");
	AcceptEntityInput(entity, "RoundWin");
	RemoveEntity(entity);
}

// The target that Strange weapons count (titantf/titan#1950): our own Steam account plays here as a real player, as
// Steam counts no kill of a bot. titan-server says who it is and when it is here (titan-server/farm-target.sp); this
// file puts it on the target spot of the team that has no AFK player there. It never moves or shoots, takes damage as
// anyone does, and is back at once after a kill (titan-server/idle.sp). It leaves while the account trades.
// Kills of it are counted on the player's account (counter `farmkill:target`) and pay nothing.

#define FARM_TARGET_TICK  1.0
#define FARM_TARGET_HOLD  5 // seconds in a row the other team must need it more
#define FARM_TARGET_TRIES 3 // times it is put back on the spot before the log says that it does not stay

static Handle s_hTarget;
static int s_iWait;       // seconds the other team has needed it more
static int s_iTries;
static float s_fDied;     // 0.0 = not dead
static bool s_bStands;    // logged once a map: on its spot, killed, back
static bool s_bKilled;
static bool s_bBack;

void FarmTarget_Init()
{
	HookEvent("player_death", Event_TargetDeath);
}

/** The idle server's configs ran. */
void FarmTarget_Start()
{
	s_iWait = 0;
	s_iTries = 0;
	s_fDied = 0.0;
	s_bStands = false;
	s_bKilled = false;
	s_bBack = false;
	if (s_hTarget == null)
	{
		s_hTarget = CreateTimer(FARM_TARGET_TICK, Timer_FarmTarget, _, TIMER_REPEAT);
	}
}

/** Is this our own account, here as a target? */
bool FarmTarget_Is(int client)
{
	return IsOn() && IsClientInGame(client) && TitanFarmTarget_Is(client);
}

/** Our own target, or 0 when it is not here. */
int FarmTarget_Find()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (FarmTarget_Is(i))
		{
			return i;
		}
	}
	return 0;
}

/** The targets a player can shoot: AFK and hired players of the other team, and whether our own is there too. */
int FarmTarget_Count(int client, bool &ours)
{
	int players = 0;
	ours = false;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i == client || !IsClientInGame(i) || GetClientTeam(i) == GetClientTeam(client))
		{
			continue;
		}
		if (FarmTarget_Is(i))
		{
			ours = FarmSpot_On(i) || !IsPlayerAlive(i); // dead for a moment only
		}
		else if (!IsFakeClient(i))
		{
			players += FarmSpot_On(i) ? 1 : 0;
		}
	}
	return players;
}

/** One second: the target is on the team that needs a target, and on its spot. */
public Action Timer_FarmTarget(Handle timer)
{
	if (!IsOn())
	{
		s_hTarget = null;
		return Plugin_Stop;
	}
	int target = FarmTarget_Find();
	if (target == 0)
	{
		s_iWait = 0;
		return Plugin_Continue;
	}
	int own = TeamIndex(GetClientTeam(target));
	int standing[2], playing[2];
	FarmTarget_Teams(standing, playing);
	int team = Farm_TargetTeam(own, standing, playing);
	if (team != own)
	{
		s_iWait++;
		if (own < 0 || s_iWait >= FARM_TARGET_HOLD)
		{
			s_iWait = 0;
			s_iTries = 0;
			FarmTarget_Move(target, team + view_as<int>(TFTeam_Red));
		}
		return Plugin_Continue;
	}
	s_iWait = 0;
	if (!IsPlayerAlive(target) || IsVectorEmpty(g_SpawnPoints[1 - own]))
	{
		return Plugin_Continue; // back in a moment, or nobody has spawned on the other team yet
	}
	if (FarmSpot_On(target))
	{
		s_iTries = 0;
		return Plugin_Continue;
	}
	s_iTries++;
	if (s_iTries <= FARM_TARGET_TRIES)
	{
		Idle_Place(target);
	}
	else if (s_iTries == FARM_TARGET_TRIES + 1)
	{
		LogMessage("Farm target: %N does not stay on the target spot", target);
	}
	return Plugin_Continue;
}

/** Per team: players who stand as a target, and players who play and want one. */
static void FarmTarget_Teams(int standing[2], int playing[2])
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i) || IsFakeClient(i) || FarmTarget_Is(i))
		{
			continue;
		}
		int team = TeamIndex(GetClientTeam(i));
		if (team < 0)
		{
			continue;
		}
		if (g_IsIdle[i] || (FarmPerks_IsHired(i) && FarmSpot_On(i)))
		{
			standing[team]++;
		}
		else if (!TitanAfk_Is(i) && !TitanAutoplay_Is(i))
		{
			playing[team]++;
		}
	}
}

/** Changes the team without a death, then spawns there; Event_Spawn puts it on the spot. */
static void FarmTarget_Move(int target, int team)
{
	int life = GetEntProp(target, Prop_Send, "m_lifeState");
	SetEntProp(target, Prop_Send, "m_lifeState", 2);
	ChangeClientTeam(target, team);
	SetEntProp(target, Prop_Send, "m_lifeState", life);
	TF2_RespawnPlayer(target);
}

/** Idle_Place put it on the spot. */
void FarmTarget_Placed(int target)
{
	if (!s_bStands)
	{
		s_bStands = true;
		LogMessage("Farm target: %N stands on the target spot (%s)", target,
			TF2_GetClientTeam(target) == TFTeam_Red ? "RED" : "BLU");
	}
	if (s_fDied > 0.0 && !s_bBack)
	{
		s_bBack = true;
		LogMessage("Farm target: %N came back to the target spot %.1f seconds after its death", target, GetEngineTime() - s_fDied);
	}
	s_fDied = 0.0;
}

public void Event_TargetDeath(Event event, const char[] name, bool dontBroadcast)
{
	int victim = GetClientOfUserId(event.GetInt("userid"));
	if (victim <= 0 || !FarmTarget_Is(victim) || (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER))
	{
		return;
	}
	s_fDied = GetEngineTime();
	int client = GetClientOfUserId(event.GetInt("attacker"));
	if (client <= 0 || client == victim || !IsClientInGame(client) || IsFakeClient(client))
	{
		return;
	}
	g_Farm[client].kills++;
	g_Farm[client].killsAll++;
	if (GetFeatureStatus(FeatureType_Native, "TitanAPI_AddCounter") == FeatureStatus_Available)
	{
		TitanAPI_AddCounter(client, FARM_KILL_KEY, 1);
	}
	if (!s_bKilled)
	{
		s_bKilled = true;
		LogMessage("Farm target: a player killed %N, counted (%d this visit, %d in total)", victim,
			g_Farm[client].kills, g_Farm[client].killsAll);
	}
}

// The respawn waits for a revive (#1680): a downed player does not go back to
// spawn while a teammate is bringing them back.
//
// TF2 has this rule itself: CTFPlayer::IsReadyToSpawn is false for 2 seconds
// after each heal of the player's marker (CTFReviveMarker::m_flLastHealTime),
// in every mode and for a Medic too. It misses three things, and has no end:
//   - this plugin's own heal (tick.sp, Tick_Fallback) never sets that time;
//   - a map with its own respawn times (trigger_player_respawn_override)
//     respawns the player without asking;
//   - somebody can heal and stop for ever.
// So each tick of a revive writes that time (TF2 then waits, for every reviver),
// keeps it up for titan_revive_hold_grace after the reviver left, sets the
// map's own time aside, and ends it all after titan_revive_hold_limit.
//
// The normal respawn always wins: TF2's hold runs out by itself 2 seconds after
// the last write, and a hold that nothing keeps up ends on the next tick
// (Hold_TickEnd). A player whose respawn time passed meanwhile respawns at the
// end of the hold instead of at the next respawn wave.
//
// Other respawns: titan-mvm asks TitanRevives_IsHeld before it respawns the
// downed. Items, perks and commands that respawn a player are a choice: they
// go through at once, and player_spawn ends the hold.

/** A next respawn further away than this is locked (No Respawns, Hardcore): never respawn there. */
#define REVIVE_HOLD_LOCKED 120.0
/** CTFPlayer's m_nPlayerState during the death animation and freeze cam. */
#define REVIVE_STATE_DYING 3

/** The end of the log line, by reason. */
enum
{
	HoldEnd_Stopped = 0,
	HoldEnd_Limit,
	HoldEnd_Choice
};
static char s_HoldEnds[][] =
{
	"which stopped",
	"which took longer than titan_revive_hold_limit",
	"until the player chose to respawn"
};

static ReviveHold g_Hold[MAXPLAYERS + 1];
static int g_iHoldMarker[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };   // reference of the marker last seen
static int g_iHoldHealth[MAXPLAYERS + 1];         // its health then
static bool g_bHoldSeen[MAXPLAYERS + 1];          // had a marker this tick
static bool g_bHoldKeyDown[MAXPLAYERS + 1];       // reload was down at the last command
static bool g_bHoldChosen[MAXPLAYERS + 1];        // pressed reload to respawn now
static int g_iHoldOverrideAt[MAXPLAYERS + 1];     // where the map's respawn time was set aside, 0 = nowhere
static float g_fHoldOverride[MAXPLAYERS + 1];     // that time

/** Is this player's respawn waiting for a revive now? */
bool Hold_IsActive(int client)
{
	return client > 0 && client <= MaxClients && g_Hold[client].Active();
}

/** Their respawn time passed, so reload respawns them at once. */
bool Hold_MayChoose(int client)
{
	return Hold_IsActive(client) && g_Hold[client].due;
}

void Hold_TickBegin()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		g_bHoldSeen[client] = false;
	}
}

/**
 * One tick of the dead `owner` of `marker`; `helped` = a teammate stands at it.
 * A Medic's beam reaches further, so rising marker health counts too.
 * True when the hold ended with a respawn: the row of the marker may be gone.
 */
bool Hold_Tick(int owner, int marker, bool helped)
{
	if (!Revives_CanOwn(owner))
	{
		return false;
	}
	int markerRef = EntIndexToEntRef(marker);
	int health = Markers_GetHealth(marker);
	bool reviving = helped || (g_iHoldMarker[owner] == markerRef && health > g_iHoldHealth[owner]);
	g_iHoldMarker[owner] = markerRef;
	g_iHoldHealth[owner] = health;
	g_bHoldSeen[owner] = true;

	float now = GetGameTime();
	bool wasDue = g_Hold[owner].due;
	int step = Hold_Step(g_Hold[owner], now, reviving, Hold_CanSpawn(owner), Hold_NextSpawn(owner), g_cvHoldGrace.FloatValue, g_cvHoldLimit.FloatValue);
	if (step == HoldStep_None)
	{
		return false;
	}
	if (step != HoldStep_Hold)
	{
		return Hold_End(owner, step == HoldStep_Limit ? HoldEnd_Limit : HoldEnd_Stopped);
	}
	if (!wasDue && g_Hold[owner].due)
	{
		// A key that is already down does not count as the choice.
		g_bHoldKeyDown[owner] = true;
		g_bHoldChosen[owner] = false;
	}
	if (g_bHoldChosen[owner])
	{
		return Hold_End(owner, HoldEnd_Choice);
	}
	Hold_SetHealTime(marker, now);
	Hold_TakeOverride(owner);
	if (helped || !g_Hold[owner].due)
	{
		// Hud_Show names the helpers; before their respawn time TF2's timer is up.
		return false;
	}
	if (reviving)
	{
		Hud_OwnerLine(owner, "You are being revived");
	}
	else
	{
		Hud_OwnerLine(owner, "The revive stopped, you respawn in a moment");
	}
	return false;
}

/** Ends the hold of everyone whose marker went away, and keeps TF2's hold off after the limit. */
void Hold_TickEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_Hold[client].Active() && !g_bHoldSeen[client])
		{
			if (IsClientInGame(client) && !IsPlayerAlive(client))
			{
				Hold_End(client, HoldEnd_Stopped);
			}
			else
			{
				Hold_Clear(client);
			}
		}
		else if (g_Hold[client].phase == Hold_Over && g_bHoldSeen[client])
		{
			// This tick's heal set it again.
			Hold_SetHealTime(EntRefToEntIndex(g_iHoldMarker[client]), 0.0);
		}
	}
}

/**
 * The hold ends and TF2's own respawn applies again. When the player's respawn
 * time passed meanwhile they respawn here and now; true when they are up.
 */
static bool Hold_End(int client, int why)
{
	bool due = g_Hold[client].due;
	float waited = Hold_Waited(g_Hold[client], GetGameTime());
	Hold_LetGo(client);
	g_Hold[client].Stop(why != HoldEnd_Stopped);
	if (!due || !Hold_MayRespawn(client))
	{
		return false;
	}
	LogMessage("Respawn held %.1f s for a revive, %s", waited, s_HoldEnds[why]);
	TF2_RespawnPlayer(client);
	return IsPlayerAlive(client);
}

/** Every held player respawns if their time passed (the wave is over). */
void Hold_EndAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_Hold[client].Active() && IsClientInGame(client) && !IsPlayerAlive(client))
		{
			Hold_End(client, HoldEnd_Stopped);
		}
		g_Hold[client].Reset();
	}
}

/** Clean state without a respawn (new round, other team, unload). */
void Hold_Cancel(int client)
{
	if (g_Hold[client].Active() && IsClientInGame(client))
	{
		Hold_LetGo(client);
	}
	Hold_Clear(client);
}

void Hold_CancelAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		Hold_Cancel(client);
	}
}

/** Forgets everything about a slot; touches no entity (map start, a new life). */
void Hold_Clear(int client)
{
	g_Hold[client].Reset();
	g_iHoldMarker[client] = INVALID_ENT_REFERENCE;
	g_iHoldHealth[client] = 0;
	g_bHoldKeyDown[client] = false;
	g_bHoldChosen[client] = false;
	g_iHoldOverrideAt[client] = 0;
	g_fHoldOverride[client] = 0.0;
}

/** player_spawn, before the marker goes: the log says whether the revive did it. */
void Hold_OnSpawn(int client)
{
	if (g_Hold[client].phase == Hold_Reviving)
	{
		int marker = EntRefToEntIndex(g_iHoldMarker[client]);
		int maxHealth = marker != INVALID_ENT_REFERENCE ? Markers_GetMaxHealth(marker) : 0;
		float waited = Hold_Waited(g_Hold[client], GetGameTime());
		if (maxHealth <= 0 || Markers_GetHealth(marker) < maxHealth)
		{
			LogMessage("A player respawned another way during a revive (held %.1f s)", waited);
		}
		else if (g_Hold[client].due)
		{
			LogMessage("Respawn held %.1f s for a revive, which finished", waited);
		}
	}
	Hold_Clear(client);
}

/** Reload while the respawn is held: respawn now, on the next tick. */
public void OnPlayerRunCmdPost(int client, int buttons, int impulse, const float vel[3], const float angles[3],
	int weapon, int subtype, int cmdnum, int tickcount, int seed, const int mouse[2])
{
	if (!g_Hold[client].due)
	{
		return;
	}
	bool down = (buttons & IN_RELOAD) != 0;
	if (down && !g_bHoldKeyDown[client])
	{
		g_bHoldChosen[client] = true;
	}
	g_bHoldKeyDown[client] = down;
}

/** TF2's hold off, and the map's own respawn time back. */
static void Hold_LetGo(int client)
{
	Hold_SetHealTime(EntRefToEntIndex(g_iHoldMarker[client]), 0.0);
	int at = g_iHoldOverrideAt[client];
	g_iHoldOverrideAt[client] = 0;
	// Not -1.0 any more: TF2 or the map set a new one.
	if (at > 0 && !IsPlayerAlive(client) && GetEntDataFloat(client, at) == -1.0)
	{
		SetEntDataFloat(client, at, g_fHoldOverride[client], false);
	}
}

/**
 * CTFReviveMarker::m_flLastHealTime, 12 bytes after the networked m_nRevives in
 * the 32-bit and the 64-bit server. Only written with the layout that native.sp
 * checks too, and when the value there can be that time.
 */
static void Hold_SetHealTime(int marker, float time)
{
	if (marker == INVALID_ENT_REFERENCE || !IsValidEntity(marker))
	{
		return;
	}
	int owner = FindSendPropInfo("CTFReviveMarker", "m_hOwner");
	int revives = FindSendPropInfo("CTFReviveMarker", "m_nRevives");
	if (owner <= 0 || revives != owner + 8)
	{
		return;
	}
	float current = GetEntDataFloat(marker, revives + 12);
	if (current >= 0.0 && current <= GetGameTime())
	{
		SetEntDataFloat(marker, revives + 12, time, false);
	}
}

/**
 * Sets the map's own respawn time (m_flRespawnTimeOverride, not networked)
 * aside: -1.0 is none, and then only the respawn waves count, which wait for a
 * revive. It stands 28 (32-bit) or 36 (64-bit) bytes before m_hReviveMarker;
 * Hold_IsOverride proves the right one, so no other value is ever changed.
 */
static void Hold_TakeOverride(int client)
{
	int forcedSkin = FindSendPropInfo("CTFPlayer", "m_nForcedSkin");
	if (g_iHoldOverrideAt[client] > 0 || forcedSkin <= 0 || !HasEntProp(client, Prop_Data, "m_flDeathTime"))
	{
		return;
	}
	float deathTime = GetEntPropFloat(client, Prop_Data, "m_flDeathTime");
	float nextSpawn = Hold_NextSpawn(client);
	int marker = forcedSkin + 4;
	int at = marker - 28;
	if (!Hold_IsOverride(GetEntDataFloat(client, at), deathTime, nextSpawn))
	{
		at = marker - 36;
		if (!Hold_IsOverride(GetEntDataFloat(client, at), deathTime, nextSpawn))
		{
			return;
		}
	}
	g_fHoldOverride[client] = GetEntDataFloat(client, at);
	g_iHoldOverrideAt[client] = at;
	SetEntDataFloat(client, at, -1.0, false);
}

/** When TF2 respawns this dead player next (the time of the spectator screen), 0.0 when it does not say. */
static float Hold_NextSpawn(int client)
{
	if (g_iHoldOverrideAt[client] > 0)
	{
		return GetEntPropFloat(client, Prop_Data, "m_flDeathTime") + g_fHoldOverride[client];
	}
	return Hold_Published(client);
}

static float Hold_Published(int client)
{
	int resource = GetPlayerResourceEntity();
	if (resource <= 0 || !HasEntProp(resource, Prop_Send, "m_flNextRespawnTime"))
	{
		return 0.0;
	}
	return GetEntPropFloat(resource, Prop_Send, "m_flNextRespawnTime", client);
}

/** The death animation and freeze cam are over. */
static bool Hold_CanSpawn(int client)
{
	return !HasEntProp(client, Prop_Send, "m_nPlayerState")
		|| GetEntProp(client, Prop_Send, "m_nPlayerState") != REVIVE_STATE_DYING;
}

/** May the plugin respawn this player: TF2 would, its respawn waves run and are not locked. */
static bool Hold_MayRespawn(int client)
{
	if (GetClientTeam(client) <= 1 || TF2_GetPlayerClass(client) == TFClass_Unknown
		|| FindEntityByClassname(-1, "tf_gamerules") == -1)
	{
		return false;
	}
	RoundState state = GameRules_GetRoundState();
	if (state != RoundState_RoundRunning && state != RoundState_BetweenRounds)
	{
		return false;
	}
	float nextSpawn = Hold_Published(client);
	return nextSpawn > 0.0 && nextSpawn <= GetGameTime() + REVIVE_HOLD_LOCKED;
}

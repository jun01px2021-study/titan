// titan-consumables: Mirror (titantf/titan#280), Black Hole (#273) and Time
// Controller (#294). fieldgear.sp calls the gate, the apply and the clean-up; all
// three wait for the server's result and are refunded when they cannot be
// delivered. The Black Hole is in trick_blackhole.sp, the Time Controller in
// trick_rewind.sp.
//
//   Mirror  for MIRROR_SECONDS the first killing blow of an enemy player does
//           nothing to the user and kills the attacker instead. One blow per use.
//
// The blow is judged in TF2's OnTakeDamageAlive, where crits, backstabs, headshots
// and the other plugins' changes are already in the damage. A blow that comes from
// a rocket, a sentry or a burn counts for the player behind it; when that player is
// dead already, the blow is only stopped. The world, bosses, tanks and robots marked
// as mini bosses go through. The blow a Mirror sends back is never turned again, so
// two Mirrors make no loop: whoever strikes first dies.
//
// Nothing of them outlives the user's death, the round, the map or the plugin.

#define MIRROR_SECONDS 10.0
#define MIRROR_AFTER 0.25 // after the blow: more hits of the same attacker (one salvo) do nothing this long
#define MIRROR_DAMAGE 1000000.0
#define MIRROR_LOG_NAME "mirror"
#define MIRROR_SOUND "items/powerup_pickup_reflect.wav"
#define MIRROR_HIT_SOUND "items/powerup_pickup_reflect_reflect_damage.wav"

static int s_iMirrorUser[MAXPLAYERS + 1]; // userid while the Mirror is up
static int s_iMirrorTeam[MAXPLAYERS + 1];
static int s_iMirrorStruck[MAXPLAYERS + 1]; // userid of the attacker whose blow was turned, 0 = still whole
static Handle s_hMirrorTimer[MAXPLAYERS + 1];
static bool s_bMirrorStriking; // a turned blow lands now

void Trick_Precache()
{
	PrecacheSound(MIRROR_SOUND);
	PrecacheSound(MIRROR_HIT_SOUND);
	BlackHole_Precache();
	Rewind_OnMapStart();
}

bool Trick_Is(const char[] fn)
{
	return StrEqual(fn, MIRROR_FUNCTION) || StrEqual(fn, BLACKHOLE_FUNCTION) || StrEqual(fn, TIMECONTROLLER_FUNCTION);
}

/** Needs entity room when it is used. */
bool Trick_Spawns(const char[] fn)
{
	return StrEqual(fn, BLACKHOLE_FUNCTION);
}

/** Refusals before the consume (alive and on a team: Field_CheckUsable): the item is not spent. */
bool Trick_CheckUsable(int client, const char[] fn)
{
	if (StrEqual(fn, BLACKHOLE_FUNCTION))
	{
		return BlackHole_CheckUsable(client);
	}
	if (StrEqual(fn, TIMECONTROLLER_FUNCTION))
	{
		return Rewind_CheckUsable(client);
	}
	return Mirror_CheckUsable(client);
}

/** The server confirmed the consume. False = refund. */
bool Trick_Apply(int client, const char[] fn)
{
	if (!IsPlayerAlive(client) || GetClientTeam(client) < 2)
	{
		return false;
	}
	if (StrEqual(fn, BLACKHOLE_FUNCTION))
	{
		return BlackHole_Apply(client);
	}
	if (StrEqual(fn, TIMECONTROLLER_FUNCTION))
	{
		return Rewind_Apply(client);
	}
	return Mirror_Apply(client);
}

/**
 * Nothing of these items stays on this player: death, respawn, disconnect, the
 * end or start of a round and the unload. `lives` = they play on, so a lost
 * Mirror is told.
 */
void Trick_End(int client, bool lives)
{
	Mirror_End(client, lives);
	BlackHole_End(client);
	Rewind_Forget(client);
}

/** Map end: TIMER_FLAG_NO_MAPCHANGE closes the timers. */
void Trick_OnMapEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		s_hMirrorTimer[client] = null;
		Mirror_End(client, false);
	}
	BlackHole_OnMapEnd();
	Rewind_OnMapEnd();
}

/** An MvM giant, a Sentry Buster or a legend. A player grown by an item is none. */
bool Trick_IsMiniBoss(int client)
{
	return HasEntProp(client, Prop_Send, "m_bIsMiniBoss") && GetEntProp(client, Prop_Send, "m_bIsMiniBoss") != 0;
}

/* --------------------------------- Mirror --------------------------------- */

static bool Mirror_CheckUsable(int client)
{
	if (s_iMirrorUser[client] != 0)
	{
		Titan_PrintPlain(client, "\x07FF4040Your last Mirror is still up. The item was not consumed.");
		return false;
	}
	if (Trick_IsMiniBoss(client))
	{
		Titan_PrintPlain(client, "\x07FF4040A giant or a legend cannot use a Mirror. The item was not consumed.");
		return false;
	}
	return true;
}

static bool Mirror_Apply(int client)
{
	if (s_iMirrorUser[client] != 0 || Trick_IsMiniBoss(client))
	{
		return false;
	}
	s_iMirrorUser[client] = GetClientUserId(client);
	s_iMirrorTeam[client] = GetClientTeam(client);
	s_iMirrorStruck[client] = 0;
	SDKHook(client, SDKHook_OnTakeDamageAlive, Mirror_OnTakeDamage);
	Mirror_StartTimer(client, MIRROR_SECONDS);
	EmitSoundToAll(MIRROR_SOUND, client);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s holds up a \x07AC00E6Mirror\x01: whoever kills them in the next %d seconds dies instead!", name, RoundToFloor(MIRROR_SECONDS));
	LogMessage("Mirror: %L is guarded for %.0f seconds", client, MIRROR_SECONDS);
	return true;
}

static void Mirror_StartTimer(int client, float seconds)
{
	delete s_hMirrorTimer[client];
	s_hMirrorTimer[client] = CreateTimer(seconds, Timer_MirrorEnd, client, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Mirror_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	if (s_bMirrorStriking || attacker == victim || !Cons_IsValid(attacker)
		|| !Field_IsSame(victim, s_iMirrorUser[victim], s_iMirrorTeam[victim]))
	{
		return Plugin_Continue;
	}
	int userid = GetClientUserId(attacker);
	if (s_iMirrorStruck[victim] != 0)
	{
		return s_iMirrorStruck[victim] == userid ? Plugin_Handled : Plugin_Continue;
	}
	// TF2 rounds the damage to whole health
	if (damage + 0.5 < float(GetClientHealth(victim)) || GetClientTeam(attacker) < 2
		|| GetClientTeam(attacker) == s_iMirrorTeam[victim] || Trick_IsMiniBoss(attacker))
	{
		return Plugin_Continue;
	}
	s_iMirrorStruck[victim] = userid;
	Mirror_StartTimer(victim, MIRROR_AFTER);
	DataPack pack = new DataPack();
	pack.WriteCell(s_iMirrorUser[victim]);
	pack.WriteCell(userid);
	RequestFrame(Mirror_StrikeBack, pack); // not inside the hit that is still being dealt
	return Plugin_Handled;
}

/** The turned blow lands on the attacker, a frame after it was stopped. */
public void Mirror_StrikeBack(DataPack pack)
{
	pack.Reset();
	int client = GetClientOfUserId(pack.ReadCell());
	int attacker = GetClientOfUserId(pack.ReadCell());
	delete pack;
	if (client == 0 || !IsClientInGame(client))
	{
		return;
	}
	if (IsPlayerAlive(client))
	{
		TF2_RemoveCondition(client, TFCond_OnFire); // the next burn tick would kill all the same
		TF2_RemoveCondition(client, TFCond_Bleeding);
	}
	EmitSoundToAll(MIRROR_HIT_SOUND, client);
	char name[TITAN_CHAT_NAME_BYTES], other[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	if (attacker == 0 || !IsClientInGame(attacker))
	{
		Titan_PrintPlainAll("The \x07AC00E6Mirror\x01 of %s stopped a killing blow!", name);
		return;
	}
	TitanChat_StyledName(attacker, other, sizeof(other));
	if (!IsPlayerAlive(attacker) || GetClientTeam(attacker) == GetClientTeam(client))
	{
		Titan_PrintPlainAll("The \x07AC00E6Mirror\x01 of %s stopped a killing blow of %s\x01!", name, other);
		LogMessage("Mirror: %L stopped a killing blow of %L", client, attacker);
		return;
	}
	Titan_PrintPlainAll("The \x07AC00E6Mirror\x01 of %s turned a killing blow back at %s\x01!", name, other);
	LogMessage("Mirror: %L turned a killing blow back at %L", client, attacker);
	s_bMirrorStriking = true;
	World_Strike(attacker, client, MIRROR_DAMAGE, DMG_GENERIC, MIRROR_LOG_NAME);
	s_bMirrorStriking = false;
}

public Action Timer_MirrorEnd(Handle timer, int client)
{
	s_hMirrorTimer[client] = null; // this timer ends now; Mirror_End must not delete it
	Mirror_End(client, true);
	return Plugin_Stop;
}

static void Mirror_End(int client, bool tell)
{
	if (s_iMirrorUser[client] == 0)
	{
		return;
	}
	bool same = IsClientInGame(client) && GetClientUserId(client) == s_iMirrorUser[client];
	bool whole = s_iMirrorStruck[client] == 0;
	s_iMirrorUser[client] = 0;
	s_iMirrorStruck[client] = 0;
	delete s_hMirrorTimer[client];
	if (!same)
	{
		return; // the hook went with the player
	}
	SDKUnhook(client, SDKHook_OnTakeDamageAlive, Mirror_OnTakeDamage);
	if (tell && whole && IsPlayerAlive(client))
	{
		Titan_PrintPlain(client, "Your \x07AC00E6Mirror\x01 is gone.");
	}
}

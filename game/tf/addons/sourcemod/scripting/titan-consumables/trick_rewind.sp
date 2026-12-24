// titan-consumables: Time Controller (titantf/titan#294), called by trick.sp.
//
// The user, and only the user, goes back REWIND_SECONDS: place, view, health and
// ammo. Health and ammo never get less than they are now, and health never goes
// over the normal maximum. Metal, cloak, charge meters, thrown items, buildings and
// everybody else stay as they are.
//
// For that a small history is kept of every living human player: REWIND_SAMPLES
// samples, one every REWIND_STEP seconds, in the modes where the item works. It
// starts again on a spawn, a death, a new team or class, the start or end of a round,
// a jump in place that no speed explains (map teleport, teleporter, Random Teleport,
// Space Warp) and a rewind, so nobody is taken back through one of those.
//
// The old place is used only when it is free now; else the item is not spent, or
// refunded when it got blocked while the server answered.

#define REWIND_STEP 0.5
#define REWIND_SAMPLES 11         // the oldest is 10 steps before the newest: 5 to 5.5 seconds ago
#define REWIND_SECONDS 5
#define REWIND_TOO_OLD 6.5        // the timer stood still in between
#define REWIND_SPEED 450.0        // a jump in place is judged by at least this speed
#define REWIND_SPEED_SLACK 1.5    // the speed changed between two samples
#define REWIND_JUMP 200.0
#define REWIND_LIFT 1.0           // clear of the floor
#define REWIND_WEAPONS 2          // slots 0 and 1; TF2's ammo types 1 and 2 belong to them
#define REWIND_BEGGARS 730        // fires what is in its clip by itself

enum struct RewindSample
{
	float at;
	float pos[3];
	float angles[3];
	float speed;
	int health;
	int weapon[REWIND_WEAPONS]; // entity reference
	int clip[REWIND_WEAPONS];   // -1 = no clip
	int ammo[REWIND_WEAPONS];
}

static RewindSample s_Rewind[(MAXPLAYERS + 1) * REWIND_SAMPLES];
static int s_iRewindCount[MAXPLAYERS + 1]; // samples of this life
static int s_iRewindNext[MAXPLAYERS + 1];  // where the next one goes: the oldest once all are used
static int s_iRewindUser[MAXPLAYERS + 1];  // whose they are
static int s_iRewindTeam[MAXPLAYERS + 1];
static TFClassType s_iRewindClass[MAXPLAYERS + 1];
static Handle s_hRewindTimer;

void Rewind_OnMapStart()
{
	PrecacheSound(SOUND_APPEAR);
	PrecacheSound(SOUND_DISAPPEAR);
	Titan_PrecacheParticle(PRTCL_APPEAR);
	Titan_PrecacheParticle(PRTCL_DISAPPEAR);
	if (s_hRewindTimer == null)
	{
		s_hRewindTimer = CreateTimer(REWIND_STEP, Timer_RewindSample, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

void Rewind_OnMapEnd()
{
	s_hRewindTimer = null;
	for (int client = 1; client <= MaxClients; client++)
	{
		Rewind_Forget(client);
	}
}

void Rewind_Forget(int client)
{
	s_iRewindCount[client] = 0;
}

/* --------------------------------- history -------------------------------- */

public Action Timer_RewindSample(Handle timer)
{
	bool allowed = Field_ModeAllows(TIMECONTROLLER_FUNCTION);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!allowed || !Cons_IsHuman(client) || !IsPlayerAlive(client) || GetClientTeam(client) < 2)
		{
			Rewind_Forget(client);
			continue;
		}
		if (!Rewind_Holds(client))
		{
			Rewind_Forget(client);
		}
		Rewind_Sample(client);
	}
	return Plugin_Continue;
}

static float Rewind_Speed(int client)
{
	float velocity[3];
	GetEntPropVector(client, Prop_Data, "m_vecAbsVelocity", velocity);
	return GetVectorLength(velocity);
}

/** The samples are of this player, team and class, and lead to where they are now without a teleport. */
static bool Rewind_Holds(int client)
{
	if (s_iRewindCount[client] == 0 || !Field_IsSame(client, s_iRewindUser[client], s_iRewindTeam[client])
		|| TF2_GetPlayerClass(client) != s_iRewindClass[client])
	{
		return false;
	}
	RewindSample last;
	last = s_Rewind[client * REWIND_SAMPLES + (s_iRewindNext[client] + REWIND_SAMPLES - 1) % REWIND_SAMPLES];
	float pos[3], fastest = Rewind_Speed(client);
	GetClientAbsOrigin(client, pos);
	if (last.speed > fastest)
	{
		fastest = last.speed;
	}
	if (fastest < REWIND_SPEED)
	{
		fastest = REWIND_SPEED;
	}
	return GetVectorDistance(pos, last.pos) <= fastest * REWIND_SPEED_SLACK * (GetGameTime() - last.at) + REWIND_JUMP;
}

static void Rewind_Sample(int client)
{
	if (s_iRewindCount[client] == 0)
	{
		s_iRewindNext[client] = 0;
		s_iRewindUser[client] = GetClientUserId(client);
		s_iRewindTeam[client] = GetClientTeam(client);
		s_iRewindClass[client] = TF2_GetPlayerClass(client);
	}
	RewindSample sample;
	sample.at = GetGameTime();
	GetClientAbsOrigin(client, sample.pos);
	GetClientEyeAngles(client, sample.angles);
	sample.speed = Rewind_Speed(client);
	sample.health = GetClientHealth(client);
	for (int slot = 0; slot < REWIND_WEAPONS; slot++)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		sample.weapon[slot] = weapon > MaxClients ? EntIndexToEntRef(weapon) : INVALID_ENT_REFERENCE;
		sample.clip[slot] = Rewind_Clip(weapon);
		sample.ammo[slot] = GetEntProp(client, Prop_Send, "m_iAmmo", _, slot + 1);
	}
	s_Rewind[client * REWIND_SAMPLES + s_iRewindNext[client]] = sample;
	s_iRewindNext[client] = (s_iRewindNext[client] + 1) % REWIND_SAMPLES;
	if (s_iRewindCount[client] < REWIND_SAMPLES)
	{
		s_iRewindCount[client]++;
	}
}

/** Shots in the clip, or -1 for a weapon without one that can be filled. */
static int Rewind_Clip(int weapon)
{
	if (weapon <= MaxClients || !HasEntProp(weapon, Prop_Send, "m_iClip1")
		|| GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex") == REWIND_BEGGARS)
	{
		return -1;
	}
	return GetEntProp(weapon, Prop_Send, "m_iClip1");
}

/* --------------------------------- rewind --------------------------------- */

/** Everything but the user and their own team, which TF2 lets them walk through. */
public bool Rewind_TraceBlockers(int entity, int contentsMask, any client)
{
	return entity < 1 || entity > MaxClients || (entity != client && GetClientTeam(entity) != GetClientTeam(client));
}

static bool Rewind_IsFree(int client, const float pos[3])
{
	float mins[3], maxs[3];
	GetClientMins(client, mins);
	GetClientMaxs(client, maxs);
	TR_TraceHullFilter(pos, pos, mins, maxs, MASK_PLAYERSOLID, Rewind_TraceBlockers, client);
	if (TR_DidHit())
	{
		return false;
	}
	TitanSpots_ReadMap();
	return !TitanSpots_InTrigger(pos, TITAN_SPOTS_HURTS, 0.0);
}

/** Where in s_Rewind the moment to go back to is; -1 with the reason in `why` when there is none or it cannot be used. */
static int Rewind_Find(int client, char[] why, int maxlen)
{
	if (Player_IsTeleporting(client) || TF2_IsPlayerInCondition(client, TFCond_Taunting)
		|| TF2_IsPlayerInCondition(client, TFCond_HalloweenKart) || TF2_IsPlayerInCondition(client, TFCond_HalloweenGhostMode))
	{
		strcopy(why, maxlen, "You cannot rewind time while you taunt, phase away, drive a kart or are a ghost.");
		return -1;
	}
	if (GetEntPropEnt(client, Prop_Send, "m_hItem") != -1)
	{
		strcopy(why, maxlen, "You cannot rewind time while you carry the intelligence. Drop it first.");
		return -1;
	}
	int oldest = client * REWIND_SAMPLES + s_iRewindNext[client];
	if (s_iRewindCount[client] < REWIND_SAMPLES || !Rewind_Holds(client) || GetGameTime() - s_Rewind[oldest].at > REWIND_TOO_OLD)
	{
		FormatEx(why, maxlen, "There is nothing to go back to yet: you need about %d seconds in the same life since your last teleport.", REWIND_SECONDS + 1);
		return -1;
	}
	float pos[3];
	pos = s_Rewind[oldest].pos;
	pos[2] += REWIND_LIFT;
	if (!Rewind_IsFree(client, pos))
	{
		FormatEx(why, maxlen, "The place where you were %d seconds ago is blocked now.", REWIND_SECONDS);
		return -1;
	}
	return oldest;
}

bool Rewind_CheckUsable(int client)
{
	char why[160];
	if (Rewind_Find(client, why, sizeof(why)) == -1)
	{
		Titan_PrintPlain(client, "\x07FF4040%s The item was not consumed.", why);
		return false;
	}
	return true;
}

/** Back to the place of REWIND_SECONDS ago as of now. False = refund. */
bool Rewind_Apply(int client)
{
	char why[160];
	int index = Rewind_Find(client, why, sizeof(why));
	if (index == -1)
	{
		Titan_PrintPlain(client, "\x07FF4040%s", why);
		return false;
	}
	RewindSample sample;
	sample = s_Rewind[index];
	sample.pos[2] += REWIND_LIFT;
	float at[3], still[3];
	GetClientAbsOrigin(client, at);
	at[2] += 40.0;
	Cons_Particle(at, PRTCL_DISAPPEAR, 3.0);
	EmitAmbientSound(SOUND_DISAPPEAR, at, client);
	sample.angles[2] = 0.0;
	TeleportEntity(client, sample.pos, sample.angles, still);
	Pad_NoFallDamage(client); // the old place may be in the air
	at = sample.pos;
	at[2] += 40.0;
	Cons_Particle(at, PRTCL_APPEAR, 3.0);
	EmitAmbientSound(SOUND_APPEAR, at, client);

	int health = GetClientHealth(client), most = GetEntProp(client, Prop_Data, "m_iMaxHealth");
	int back = sample.health < most ? sample.health : most;
	if (back > health)
	{
		SetEntityHealth(client, back);
	}
	Rewind_GiveAmmo(client, sample);
	Rewind_Forget(client);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used a \x07008EC1Time Controller\x01 and went back %d seconds in time!", name, REWIND_SECONDS);
	LogMessage("Time Controller: %L went back %.1f seconds, health %d to %d", client, GetGameTime() - sample.at, health, GetClientHealth(client));
	return true;
}

/** The ammo of then where it was more, for weapons the user still holds. */
static void Rewind_GiveAmmo(int client, RewindSample sample)
{
	for (int slot = 0; slot < REWIND_WEAPONS; slot++)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		if (weapon <= MaxClients || EntIndexToEntRef(weapon) != sample.weapon[slot])
		{
			continue;
		}
		int clip = Rewind_Clip(weapon);
		if (clip != -1 && sample.clip[slot] > clip)
		{
			SetEntProp(weapon, Prop_Send, "m_iClip1", sample.clip[slot]);
		}
		if (sample.ammo[slot] > GetEntProp(client, Prop_Send, "m_iAmmo", _, slot + 1))
		{
			SetEntProp(client, Prop_Send, "m_iAmmo", sample.ammo[slot], _, slot + 1);
		}
	}
}

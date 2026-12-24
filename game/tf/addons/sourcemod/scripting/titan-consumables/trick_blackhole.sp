// titan-consumables: Black Hole (titantf/titan#273), called by trick.sp.
//
// A hole over the ground the user aims at pulls the enemies in its sight toward it
// for BLACKHOLE_SECONDS and hurts them a little. The pull only sets their speed and
// never moves them itself, so TF2's own collision keeps everyone out of the walls.
// Left alone: the user's team, players in a spawn room, cloaked and disguised
// players (it gives no Spy away), players who cannot be hurt, giants and legends.
//
// One hole at a time, with a cooldown for the whole server. It closes with its time,
// the user's death, disconnect or change of team, the end of the round, a map change
// and a plugin unload.

#define BLACKHOLE_SECONDS 4.0
#define BLACKHOLE_TICK 0.1
#define BLACKHOLE_RADIUS 450.0
#define BLACKHOLE_HEIGHT 60.0     // over the ground, about a player's middle
#define BLACKHOLE_SPEED 400.0     // units per second; a Scout runs at 400
#define BLACKHOLE_EASE 4.0        // slower by this times the distance near the middle, so nobody swings
#define BLACKHOLE_GRAVITY 40.0    // what gravity takes on average in a tick
#define BLACKHOLE_LIFT 270.0      // TF2 keeps a player on the ground below 250
#define BLACKHOLE_HURT_TICKS 5    // damage every half second
#define BLACKHOLE_DAMAGE 10.0     // 80 for somebody held the whole time
#define BLACKHOLE_COOLDOWN 120    // seconds, for the whole server
#define BLACKHOLE_LOG_NAME "black_hole"
#define BLACKHOLE_PARTICLE "eyeboss_tp_vortex" // about 300 units wide, plays on for as long as it exists
#define BLACKHOLE_SOUND "items/powerup_pickup_supernova_activate.wav"

static float s_flHoleSpot[MAXPLAYERS + 1][3];
static bool s_bHoleSpot[MAXPLAYERS + 1]; // s_flHoleSpot holds the checked spot of a use
static int s_iHoleClient; // whose hole is open, 0 = none
static int s_iHoleUser;   // their userid
static int s_iHoleTeam;
static float s_flHolePos[3];
static int s_iHoleTick;
static int s_iHoleRef = INVALID_ENT_REFERENCE;
static int s_iHoleAt; // GetTime() of the last one on this server, 0 = none
static Handle s_hHoleTimer;

void BlackHole_Precache()
{
	PrecacheSound(BLACKHOLE_SOUND);
	PrecacheSound(SOUND_DISAPPEAR);
	Titan_PrecacheParticle(BLACKHOLE_PARTICLE);
}

void BlackHole_OnMapEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		s_bHoleSpot[client] = false;
	}
	s_hHoleTimer = null;
	s_iHoleClient = 0;
	s_iHoleRef = INVALID_ENT_REFERENCE;
	s_iHoleAt = 0;
}

/** Over the ground the user aims at, with room for a player, away from spawn rooms and kill triggers. */
static bool BlackHole_FindSpot(int client, float out[3])
{
	float ground[3];
	if (!Conjure_MeteorSpot(client, ground) || TitanSpots_InTrigger(ground, TITAN_SPOTS_HURTS, 96.0))
	{
		return false;
	}
	out = ground;
	out[2] += BLACKHOLE_HEIGHT;
	TR_TraceRayFilter(ground, out, MASK_SOLID, RayType_EndPoint, Cons_TraceIgnorePlayers);
	return !TR_DidHit();
}

bool BlackHole_CheckUsable(int client)
{
	int left = Conjure_CooldownLeft(s_iHoleAt, BLACKHOLE_COOLDOWN);
	if (left > 0)
	{
		Cons_PrintCooldown(client, "Black Hole", left);
		return false;
	}
	s_bHoleSpot[client] = BlackHole_FindSpot(client, s_flHoleSpot[client]);
	if (!s_bHoleSpot[client])
	{
		Titan_PrintPlain(client, "\x07FF4040Aim at open ground closer to you, away from spawn rooms and deadly pits. The item was not consumed.");
		return false;
	}
	return true;
}

bool BlackHole_Apply(int client)
{
	if (s_iHoleClient != 0 || Conjure_CooldownLeft(s_iHoleAt, BLACKHOLE_COOLDOWN) > 0 || !Cons_CanSpawnEntity())
	{
		return false; // somebody else's went first
	}
	if (!s_bHoleSpot[client] && !BlackHole_FindSpot(client, s_flHoleSpot[client]))
	{
		return false; // the plugin was reloaded since the use
	}
	s_bHoleSpot[client] = false;
	s_flHolePos = s_flHoleSpot[client];
	s_iHoleAt = GetTime();
	s_iHoleClient = client;
	s_iHoleUser = GetClientUserId(client);
	s_iHoleTeam = GetClientTeam(client);
	s_iHoleTick = 0;
	int vortex = Titan_CreateParticleAt(BLACKHOLE_PARTICLE, s_flHolePos, BLACKHOLE_SECONDS + 1.0);
	s_iHoleRef = vortex > MaxClients ? EntIndexToEntRef(vortex) : INVALID_ENT_REFERENCE;
	float ring[3];
	ring = s_flHolePos;
	ring[2] -= BLACKHOLE_HEIGHT;
	Cons_CreateCircle(ring, BLACKHOLE_RADIUS, BLACKHOLE_SECONDS, 6.0, { 150, 60, 255, 255 }, false);
	EmitAmbientSound(BLACKHOLE_SOUND, s_flHolePos, _, SNDLEVEL_GUNFIRE);
	delete s_hHoleTimer;
	s_hHoleTimer = CreateTimer(BLACKHOLE_TICK, Timer_BlackHole, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s opened a \x07AC00E6Black Hole\x01: stay out of the ring!", name);
	LogMessage("Black Hole: %L opened one for %.0f seconds", client, BLACKHOLE_SECONDS);
	return true;
}

public Action Timer_BlackHole(Handle timer)
{
	s_iHoleTick++;
	if (s_iHoleClient == 0 || float(s_iHoleTick) * BLACKHOLE_TICK > BLACKHOLE_SECONDS + 0.05
		|| !Field_IsSame(s_iHoleClient, s_iHoleUser, s_iHoleTeam) || !IsPlayerAlive(s_iHoleClient))
	{
		s_hHoleTimer = null; // this timer ends now; BlackHole_Close must not delete it
		BlackHole_Close();
		return Plugin_Stop;
	}
	bool hurts = s_iHoleTick % BLACKHOLE_HURT_TICKS == 0;
	float at[3];
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!Conjure_CanStrike(i, s_iHoleTeam) || GetEntityMoveType(i) != MOVETYPE_WALK || Trick_IsMiniBoss(i))
		{
			continue;
		}
		Conjure_Middle(i, at);
		float distance = GetVectorDistance(s_flHolePos, at);
		if (distance > BLACKHOLE_RADIUS || TitanSpots_InTrigger(at, TITAN_SPOTS_ROOMS, 0.0))
		{
			continue;
		}
		TR_TraceRayFilter(s_flHolePos, at, MASK_SOLID, RayType_EndPoint, Cons_TraceIgnorePlayers);
		if (TR_DidHit())
		{
			continue;
		}
		BlackHole_Pull(i, at, distance);
		if (hurts)
		{
			World_Strike(i, s_iHoleClient, BLACKHOLE_DAMAGE, DMG_GENERIC, BLACKHOLE_LOG_NAME);
			if (s_iHoleClient == 0)
			{
				break; // the round ended with this kill: the hole is closed
			}
		}
	}
	return Plugin_Continue;
}

/** Toward the hole, off the ground (friction would hold them), slower close to it. */
static void BlackHole_Pull(int client, const float at[3], float distance)
{
	float speed = distance * BLACKHOLE_EASE, velocity[3];
	if (speed > BLACKHOLE_SPEED)
	{
		speed = BLACKHOLE_SPEED;
	}
	MakeVectorFromPoints(at, s_flHolePos, velocity);
	NormalizeVector(velocity, velocity);
	ScaleVector(velocity, speed);
	velocity[2] += BLACKHOLE_GRAVITY;
	if ((GetEntityFlags(client) & FL_ONGROUND) && velocity[2] < BLACKHOLE_LIFT)
	{
		velocity[2] = BLACKHOLE_LIFT;
	}
	SetEntPropEnt(client, Prop_Send, "m_hGroundEntity", -1);
	TeleportEntity(client, NULL_VECTOR, NULL_VECTOR, velocity);
}

/** The hole of `client`, if one is open, closes. */
void BlackHole_End(int client)
{
	s_bHoleSpot[client] = false;
	if (s_iHoleClient == client)
	{
		BlackHole_Close();
	}
}

static void BlackHole_Close()
{
	delete s_hHoleTimer;
	if (s_iHoleClient == 0)
	{
		return;
	}
	s_iHoleClient = 0;
	Field_Kill(s_iHoleRef);
	EmitAmbientSound(SOUND_DISAPPEAR, s_flHolePos);
}

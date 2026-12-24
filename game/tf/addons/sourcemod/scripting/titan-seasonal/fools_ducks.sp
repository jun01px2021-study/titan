// titan-seasonal: ducks for April Fools (#100). While the holiday is on
// (calendar.sp, also `sm_fh`), TF2's own bonus ducks float up out of a player
// who takes damage and are gone after DUCKS_SECONDS. They are not solid, nobody
// can pick them up and a cloaked Spy has none, so they change nothing in play.
// At most DUCKS_ALIVE at once on the server, one burst per player every
// DUCKS_COOLDOWN seconds, and none when edicts run short
// (Titan_CanSpawnEntity). `titan_fools_ducks 0` switches them off.

// The models of the duck hunt race (titan-missions/sidequest-pickups.sp).
#define DUCK_MODEL "models/workshop/player/items/pyro/eotl_ducky/eotl_bonus_duck.mdl"
#define DUCK_FALLBACK "models/items/target_duck.mdl"
#define DUCKS_ALIVE 16
#define DUCKS_A_HIT 2
#define DUCKS_SECONDS 3.0
#define DUCKS_COOLDOWN 1.5

static ConVar s_cvDucks;
static int s_iDuckRef[DUCKS_ALIVE] = { INVALID_ENT_REFERENCE, ... };
static float s_flDuckNext[MAXPLAYERS + 1]; // engine time
static char s_sDuckModel[PLATFORM_MAX_PATH]; // "" = not looked up on this map
static bool s_bDuckMissing;

void Ducks_Init()
{
	s_cvDucks = CreateConVar("titan_fools_ducks", "1", "Ducks out of players who take damage during April Fools (1 = on)", _, true, 0.0, true, 1.0);
	HookEvent("player_hurt", Ducks_OnPlayerHurt);
}

static bool Ducks_On()
{
	return s_cvDucks.BoolValue && Holiday_Active(Holiday_AprilFools);
}

void Ducks_OnMapStart()
{
	for (int i = 0; i < DUCKS_ALIVE; i++)
	{
		s_iDuckRef[i] = INVALID_ENT_REFERENCE;
	}
	s_sDuckModel[0] = '\0';
	s_bDuckMissing = false;
	if (Ducks_On())
	{
		LogMessage("April Fools ducks: %s", Ducks_Model() ? "on" : "off, this server has no duck model");
	}
}

void Ducks_OnPluginEnd()
{
	for (int i = 0; i < DUCKS_ALIVE; i++)
	{
		int duck = EntRefToEntIndex(s_iDuckRef[i]);
		if (duck > MaxClients)
		{
			RemoveEntity(duck);
		}
	}
}

/** The model is looked up and precached once a map, on the first need. */
static bool Ducks_Model()
{
	if (s_sDuckModel[0] == '\0' && !s_bDuckMissing)
	{
		s_bDuckMissing = !FileExists(DUCK_MODEL, true) && !FileExists(DUCK_FALLBACK, true);
		if (!s_bDuckMissing)
		{
			strcopy(s_sDuckModel, sizeof(s_sDuckModel), FileExists(DUCK_MODEL, true) ? DUCK_MODEL : DUCK_FALLBACK);
			PrecacheModel(s_sDuckModel, true);
		}
	}
	return !s_bDuckMissing;
}

public void Ducks_OnPlayerHurt(Event event, const char[] name, bool dontBroadcast)
{
	if (!Ducks_On() || event.GetInt("damageamount") <= 0)
	{
		return;
	}
	int client = GetClientOfUserId(event.GetInt("userid"));
	float now = GetEngineTime();
	if (client <= 0 || !IsClientInGame(client) || now < s_flDuckNext[client])
	{
		return;
	}
	s_flDuckNext[client] = now + DUCKS_COOLDOWN;
	if (TF2_IsPlayerInCondition(client, TFCond_Cloaked) || Seasonal_NoSpawnMode() || !Ducks_Model())
	{
		return;
	}
	float pos[3];
	GetClientAbsOrigin(client, pos);
	int left = DUCKS_A_HIT;
	for (int i = 0; i < DUCKS_ALIVE && left > 0; i++)
	{
		if (EntRefToEntIndex(s_iDuckRef[i]) != INVALID_ENT_REFERENCE)
		{
			continue;
		}
		s_iDuckRef[i] = Ducks_Spawn(pos);
		if (s_iDuckRef[i] == INVALID_ENT_REFERENCE)
		{
			return;
		}
		left--;
	}
}

/** One duck that turns and floats up from a player at `pos`. Its reference, or INVALID_ENT_REFERENCE. */
static int Ducks_Spawn(const float pos[3])
{
	if (!Titan_CanSpawnEntity())
	{
		return INVALID_ENT_REFERENCE;
	}
	int duck = CreateEntityByName("prop_dynamic_override");
	if (duck == -1)
	{
		return INVALID_ENT_REFERENCE;
	}
	float at[3], angles[3], velocity[3], turn[3];
	at[0] = pos[0] + GetRandomFloat(-20.0, 20.0);
	at[1] = pos[1] + GetRandomFloat(-20.0, 20.0);
	at[2] = pos[2] + GetRandomFloat(50.0, 70.0);
	angles[1] = GetRandomFloat(-180.0, 180.0);
	velocity[0] = GetRandomFloat(-30.0, 30.0);
	velocity[1] = GetRandomFloat(-30.0, 30.0);
	velocity[2] = GetRandomFloat(25.0, 45.0);
	turn[1] = GetRandomFloat(120.0, 240.0);
	DispatchKeyValue(duck, "model", s_sDuckModel);
	DispatchKeyValue(duck, "solid", "0");
	DispatchKeyValue(duck, "disableshadows", "1");
	TeleportEntity(duck, at, angles, NULL_VECTOR);
	if (!DispatchSpawn(duck))
	{
		RemoveEntity(duck);
		return INVALID_ENT_REFERENCE;
	}
	// Moved by the engine (no-clip), like the pickups of titan-missions.
	SetEntityMoveType(duck, MOVETYPE_NOCLIP);
	SetEntPropVector(duck, Prop_Data, "m_vecAngVelocity", turn);
	TeleportEntity(duck, NULL_VECTOR, NULL_VECTOR, velocity);
	Titan_KillEntityIn(duck, DUCKS_SECONDS);
	return EntIndexToEntRef(duck);
}

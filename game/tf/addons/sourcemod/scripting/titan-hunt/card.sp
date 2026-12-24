// titan-hunt: the card in the world. A prop without collision that the engine
// turns and floats, with a faint glow that no wall lets through, and a timer
// that looks who touches it. No trigger, no hook, nothing per frame.

#define HUNT_PROP_NAME "titan_hunt_card"
#define HUNT_SCALE "0.6"           // the cut-outs are as tall as a player
#define HUNT_FLOAT 18.0            // above the floor
#define HUNT_BOB 5.0               // up and down from there
#define HUNT_BOB_SECONDS 1.6
#define HUNT_SPIN 75.0             // degrees a second
#define HUNT_GLOW "224 218 102 110" // the gold of the chat, half seen
#define HUNT_GLOW_IN_VIEW "2"      // tf_glow's Mode: only in view, never through a wall
#define HUNT_TICK 0.1
#define HUNT_RESPAWN_SECONDS 2.0

static int s_Prop = INVALID_ENT_REFERENCE;
static int s_Glow = INVALID_ENT_REFERENCE;
static Handle s_Tick;
static bool s_Walked;              // the spot finder knows this map
static bool s_ToldMode;
static bool s_Rising;
static float s_BobNext;
static float s_SpawnNext;

/** The website hides this card here. The same placement leaves it where it is. */
void Card_Set(int card, const char[] placement, const char[] name)
{
	if (placement[0] == '\0' || StrEqual(placement, g_DonePlacement))
	{
		return;
	}
	if (!StrEqual(placement, g_Placement))
	{
		Card_Remove();
		g_Card = card;
		strcopy(g_Placement, sizeof(g_Placement), placement);
		strcopy(g_CardName, sizeof(g_CardName), name);
	}
	if (g_Out)
	{
		Claim_SendPlaced(); // until the website knows
		return;
	}
	Card_Place();
}

static bool Card_ModeOk()
{
	char mode[64];
	if (GetFeatureStatus(FeatureType_Native, "TitanMode_GetId") == FeatureStatus_Available)
	{
		TitanMode_GetId(mode, sizeof(mode));
	}
	if (Hunt_ModeOk(Titan_IsMvM(), TitanNoPay_Is(), mode))
	{
		return true;
	}
	if (!s_ToldMode)
	{
		s_ToldMode = true;
		LogMessage("[hunt] No card on this map (mode \"%s\"): the website hides it on another server", mode);
	}
	return false;
}

/** Find a spot and put the card there. Without one the next answer of the website tries again. */
static void Card_Place()
{
	if (!Card_ModeOk())
	{
		return;
	}
	if (!s_Walked)
	{
		// The first card on this map: learn where players can walk first. It
		// takes seconds, the next answer of the website finds it done.
		s_Walked = true;
		TitanSpots_OnMapStart();
		return;
	}
	TitanSpotOptions opt;
	opt.Init();
	opt.side = TitanSpotSide_Any;
	float spots[1][3];
	TitanSpotSource sources[1];
	int found = TitanSpots_Find(spots, sources, opt);
	char line[512];
	TitanSpots_Summary("hunt", found, 1, sources, line, sizeof(line));
	LogMessage("%s", line);
	if (found < 1)
	{
		return;
	}
	g_Spot = spots[0];
	if (!Card_Spawn())
	{
		return;
	}
	g_Out = true;
	Clue_Read();
	LogMessage("[hunt] %s is out at %.0f %.0f %.0f (%s, %s, %s)", g_CardName, g_Spot[0], g_Spot[1], g_Spot[2], g_Side, g_Cover, g_Near);
	if (s_Tick == null)
	{
		s_Tick = CreateTimer(HUNT_TICK, Card_Tick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
	Claim_SendPlaced();
}

/** The prop and its glow over g_Spot. */
static bool Card_Spawn()
{
	s_SpawnNext = GetEngineTime() + HUNT_RESPAWN_SECONDS;
	char model[PLATFORM_MAX_PATH];
	if (!Hunt_Model(g_Card, model, sizeof(model)) || !Titan_CanSpawnEntity())
	{
		return false;
	}
	PrecacheModel(model, true);
	PrecacheSound(HUNT_SOUND_FOUND, true);
	int prop = CreateEntityByName("prop_dynamic_override");
	if (prop == -1)
	{
		return false;
	}
	float at[3], angles[3], turn[3];
	at = g_Spot;
	at[2] += HUNT_FLOAT;
	angles[1] = GetRandomFloat(-180.0, 180.0);
	turn[1] = HUNT_SPIN;
	DispatchKeyValue(prop, "targetname", HUNT_PROP_NAME);
	DispatchKeyValue(prop, "model", model);
	DispatchKeyValue(prop, "modelscale", HUNT_SCALE);
	DispatchKeyValue(prop, "solid", "0");
	DispatchKeyValue(prop, "disableshadows", "1");
	TeleportEntity(prop, at, angles, NULL_VECTOR);
	if (!DispatchSpawn(prop))
	{
		RemoveEntity(prop);
		return false;
	}
	// Turned and moved by the engine (no-clip), smooth on clients.
	SetEntityMoveType(prop, MOVETYPE_NOCLIP);
	SetEntPropVector(prop, Prop_Data, "m_vecAngVelocity", turn);
	s_Prop = EntIndexToEntRef(prop);
	s_BobNext = 0.0;

	Card_RemoveEntity(s_Glow);
	int glow = CreateEntityByName("tf_glow");
	if (glow != -1)
	{
		DispatchKeyValue(glow, "target", HUNT_PROP_NAME);
		DispatchKeyValue(glow, "GlowColor", HUNT_GLOW);
		DispatchKeyValue(glow, "Mode", HUNT_GLOW_IN_VIEW);
		DispatchSpawn(glow);
		AcceptEntityInput(glow, "Enable");
		s_Glow = EntIndexToEntRef(glow);
	}
	return true;
}

public Action Card_Tick(Handle timer)
{
	if (!g_Out)
	{
		s_Tick = null;
		return Plugin_Stop;
	}
	float now = GetEngineTime();
	int prop = EntRefToEntIndex(s_Prop);
	if (prop == INVALID_ENT_REFERENCE)
	{
		// A new round clears the map: the card goes back to the same spot.
		if (now >= s_SpawnNext)
		{
			Card_Spawn();
		}
		return Plugin_Continue;
	}
	if (now >= s_BobNext)
	{
		Card_Bob(prop, now);
	}
	if (g_Confirmed)
	{
		Claim_Check(now);
	}
	return Plugin_Continue;
}

/** Send the card to the other end of its float, from where it really is, so it never drifts. */
static void Card_Bob(int prop, float now)
{
	s_BobNext = now + HUNT_BOB_SECONDS;
	s_Rising = !s_Rising;
	float at[3], velocity[3];
	GetEntPropVector(prop, Prop_Data, "m_vecAbsOrigin", at);
	float goal = g_Spot[2] + HUNT_FLOAT + (s_Rising ? HUNT_BOB : -HUNT_BOB);
	velocity[2] = (goal - at[2]) / HUNT_BOB_SECONDS;
	TeleportEntity(prop, NULL_VECTOR, NULL_VECTOR, velocity);
}

/** Taken or called back: off the map, and this placement stays off. */
void Card_Done()
{
	strcopy(g_DonePlacement, sizeof(g_DonePlacement), g_Placement);
	Card_Remove();
}

/** No card here. Its timer sees that and stops. */
void Card_Remove()
{
	Card_RemoveEntity(s_Glow);
	Card_RemoveEntity(s_Prop);
	g_Out = false;
	g_Card = 0;
	g_Placement[0] = '\0';
	g_CardName[0] = '\0';
	Claim_Reset();
}

static void Card_RemoveEntity(int &ref)
{
	int entity = EntRefToEntIndex(ref);
	if (entity != INVALID_ENT_REFERENCE && entity > MaxClients)
	{
		RemoveEntity(entity);
	}
	ref = INVALID_ENT_REFERENCE;
}

/** The map takes its entities and the timer along. */
void Card_MapEnd()
{
	s_Prop = INVALID_ENT_REFERENCE;
	s_Glow = INVALID_ENT_REFERENCE;
	s_Tick = null;
	s_Walked = false;
	s_ToldMode = false;
	Card_Remove();
}

// titan-consumables: Royal Delivery (titantf/titan#285), Loot Radar (#281) and
// Emote Enlarger (#275), and the shared gate and clean-up of these three and of
// Spin the Wheel (#291, spinwheel.sp). All four wait for the server's answer
// (Results_WaitsForResult); an effect that cannot be delivered is refunded.
//   Royal Delivery  a flare goes up from where the user stands, and a few
//                   seconds later titan-supply drops an ordinary supply drop
//                   there (TitanSupply_CallDrop), with its normal loot. One per
//                   DELIVERY_COOLDOWN on a server. A reward: no shop sells it.
//   Loot Radar      for RADAR_SECONDS its user, and nobody else, sees every
//                   pickup of titan-supply on the map through walls
//                   (TitanSupply_RevealLoot). Ends on death and round end.
//   Emote Enlarger  the user's emotes are twice as large for ENLARGER_SECONDS
//                   (TitanEffects_EnlargeEmote), also after a death or a round.
// Off in boss modes, MvM, Attack on Teufort and Dodgeball; the Emote Enlarger
// changes only looks and works in MvM and Dodgeball too.

#define SPECTACLE_EVENT_LEN 80

#define DELIVERY_COOLDOWN 300 // seconds between two on one server
#define DELIVERY_NATIVE "TitanSupply_CallDrop"
#define DELIVERY_TICK 0.1
#define DELIVERY_FLARE_TICKS 12 // the flare rises for this long,
#define DELIVERY_TICKS 40       // and the drop comes after this long
#define DELIVERY_FLARE_HEIGHT 900.0
#define DELIVERY_SHOT_SOUND "weapons/flaregun_shoot.wav"
#define DELIVERY_BURST_SOUND "weapons/flare_detonator_explode.wav"

#define RADAR_SECONDS 10.0
#define RADAR_NATIVE "TitanSupply_RevealLoot"
#define RADAR_SOUND "misc/halloween/spell_pickup_rare.wav"

#define ENLARGER_SECONDS 600.0
#define ENLARGER_NATIVE "TitanEffects_EnlargeEmote"

static int s_iDeliveryAt;     // GetTime() of the last Royal Delivery (0 = never)
static int s_iDeliveryUserId; // who called the drop that is on its way (0 = none)
static char s_sDeliveryEvent[SPECTACLE_EVENT_LEN]; // the consume to refund
static float s_flDeliverySpot[3];
static float s_flDeliveryRise; // how far the flare rises
static int s_iDeliveryTicks;
static Handle s_hDeliveryTimer;

static Handle s_hRadarTimer[MAXPLAYERS + 1];    // runs while the player's Loot Radar does
static Handle s_hEnlargerTimer[MAXPLAYERS + 1]; // the same for the Emote Enlarger

void Spectacle_Init()
{
	HookEvent("player_death", Spectacle_OnSpawnOrDeath);
	HookEvent("player_spawn", Spectacle_OnSpawnOrDeath);
	HookEvent("teamplay_round_win", Spectacle_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEventEx("teamplay_round_stalemate", Spectacle_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEventEx("arena_win_panel", Spectacle_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEvent("teamplay_round_start", Spectacle_OnRoundEdge, EventHookMode_PostNoCopy); // a restarted round
	SpinWheel_Init();
}

void Spectacle_Precache()
{
	PrecacheSound(DELIVERY_SHOT_SOUND);
	PrecacheSound(DELIVERY_BURST_SOUND);
	PrecacheSound(RADAR_SOUND);
	SpinWheel_Precache();
}

/** One of the four items of this module. */
bool Spectacle_Is(const char[] fn)
{
	return Spectacle_Spawns(fn) || StrEqual(fn, EMOTEENLARGER_FUNCTION);
}

/** The items that need room for entities (Slots_Spawns). */
bool Spectacle_Spawns(const char[] fn)
{
	return StrEqual(fn, SPINWHEEL_FUNCTION) || StrEqual(fn, ROYALDELIVERY_FUNCTION) || StrEqual(fn, LOOTRADAR_FUNCTION);
}

/** The game modes each item works in (Slots_ModeAllows). */
bool Spectacle_ModeAllows(const char[] fn)
{
	return StrEqual(fn, EMOTEENLARGER_FUNCTION) ? Gamemode_IsNormalMode() : Gamemode_SharedCheatRules();
}

/** Refusals before the consume: the item is not spent. */
bool Spectacle_CheckUsable(int client, const char[] fn)
{
	if (!IsPlayerAlive(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You must be alive to use this. The item was not consumed.");
		return false;
	}
	if (GetClientTeam(client) < 2)
	{
		Titan_PrintPlain(client, "\x07FF4040Join a team first. The item was not consumed.");
		return false;
	}
	if (StrEqual(fn, SPINWHEEL_FUNCTION))
	{
		return SpinWheel_CheckUsable(client);
	}
	if (StrEqual(fn, ROYALDELIVERY_FUNCTION))
	{
		return RoyalDelivery_CheckUsable(client);
	}
	if (StrEqual(fn, LOOTRADAR_FUNCTION))
	{
		return LootRadar_CheckUsable(client);
	}
	return EmoteEnlarger_CheckUsable(client);
}

/** Confirmed consume. False = refund. */
bool Spectacle_Apply(int client, const char[] fn, const char[] eventId)
{
	if (!IsPlayerAlive(client) || GetClientTeam(client) < 2 || !Spectacle_ModeAllows(fn))
	{
		return false;
	}
	if (StrEqual(fn, SPINWHEEL_FUNCTION))
	{
		return SpinWheel_Start(client, eventId);
	}
	if (StrEqual(fn, ROYALDELIVERY_FUNCTION))
	{
		return RoyalDelivery_Start(client, eventId);
	}
	if (StrEqual(fn, LOOTRADAR_FUNCTION))
	{
		return LootRadar_Start(client);
	}
	return EmoteEnlarger_Start(client);
}

static bool Spectacle_HasNative(const char[] nativeName)
{
	return GetFeatureStatus(FeatureType_Native, nativeName) == FeatureStatus_Available;
}

/** Seconds left of a server-wide wait of `wait` seconds that started at GetTime() `at` (0 = never). */
int Spectacle_WaitLeft(int at, int wait)
{
	int left = at == 0 ? 0 : at + wait - GetTime();
	return left > 0 ? left : 0;
}

// ---- Royal Delivery (#285) ----

/** The spot at the user's feet; false with the reason when no drop can land there. */
static bool RoyalDelivery_Spot(int client, float spot[3], char[] why, int maxlen)
{
	float feet[3];
	GetClientAbsOrigin(client, feet);
	if (!(GetEntityFlags(client) & FL_ONGROUND) || !TitanSpots_Ground(feet, spot))
	{
		strcopy(why, maxlen, "you are not standing on the ground");
		return false;
	}
	if (!TitanSpots_IsOutdoor(spot))
	{
		strcopy(why, maxlen, "there is no open sky above you");
		return false;
	}
	return TitanSpots_PointOk(spot, "royal-delivery", why, maxlen, false);
}

static bool RoyalDelivery_CheckUsable(int client)
{
	float spot[3];
	char why[96];
	if (!Spectacle_HasNative(DELIVERY_NATIVE))
	{
		Titan_PrintPlain(client, "\x07FF4040Royal Deliveries are not available on this server right now. The item was not consumed.");
	}
	else if (Spectacle_WaitLeft(s_iDeliveryAt, DELIVERY_COOLDOWN) > 0)
	{
		Cons_PrintCooldown(client, "Royal Delivery", Spectacle_WaitLeft(s_iDeliveryAt, DELIVERY_COOLDOWN));
	}
	else if (!TitanSupply_DropReady())
	{
		Titan_PrintPlain(client, "\x07FF4040A supply drop is already on the map, or none can come right now. The item was not consumed.");
	}
	else if (!RoyalDelivery_Spot(client, spot, why, sizeof(why)))
	{
		Titan_PrintPlain(client, "\x07FF4040A supply drop cannot land here: %s. The item was not consumed.", why);
	}
	else
	{
		return true;
	}
	return false;
}

static bool RoyalDelivery_Start(int client, const char[] eventId)
{
	char why[96];
	if (s_iDeliveryUserId != 0 || Spectacle_WaitLeft(s_iDeliveryAt, DELIVERY_COOLDOWN) > 0
		|| !Spectacle_HasNative(DELIVERY_NATIVE) || !TitanSupply_DropReady())
	{
		return false; // someone else was faster
	}
	if (!RoyalDelivery_Spot(client, s_flDeliverySpot, why, sizeof(why)))
	{
		Titan_PrintPlain(client, "\x07FF4040A supply drop cannot land here: %s.", why);
		return false;
	}
	s_iDeliveryAt = GetTime();
	s_iDeliveryUserId = GetClientUserId(client);
	strcopy(s_sDeliveryEvent, sizeof(s_sDeliveryEvent), eventId);
	s_flDeliveryRise = RoyalDelivery_Rise(s_flDeliverySpot);
	s_iDeliveryTicks = 0;
	s_hDeliveryTimer = CreateTimer(DELIVERY_TICK, Timer_RoyalDelivery, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	EmitSoundToAll(DELIVERY_SHOT_SOUND, client);
	Cons_Particle(s_flDeliverySpot, "smoke_marker", DELIVERY_TICK * float(DELIVERY_TICKS));
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s fired the flare of a \x07FFD700Royal Delivery\x01: a supply drop is on its way to them!", name);
	LogMessage("Royal Delivery: %L called a supply drop to %.0f %.0f %.0f", client,
		s_flDeliverySpot[0], s_flDeliverySpot[1], s_flDeliverySpot[2]);
	return true;
}

/** How high the flare can fly above `spot` before it meets the sky. */
static float RoyalDelivery_Rise(const float spot[3])
{
	float top[3];
	top = spot;
	top[2] += DELIVERY_FLARE_HEIGHT;
	TR_TraceRayFilter(spot, top, MASK_SOLID_BRUSHONLY, RayType_EndPoint, Cons_TraceIgnorePlayers);
	return DELIVERY_FLARE_HEIGHT * TR_GetFraction();
}

public Action Timer_RoyalDelivery(Handle timer)
{
	s_iDeliveryTicks++;
	if (s_iDeliveryTicks <= DELIVERY_FLARE_TICKS)
	{
		RoyalDelivery_DrawFlare();
	}
	if (s_iDeliveryTicks < DELIVERY_TICKS)
	{
		return Plugin_Continue;
	}
	s_hDeliveryTimer = null; // this timer ends now
	if (Spectacle_HasNative(DELIVERY_NATIVE) && TitanSupply_DropReady() && TitanSupply_CallDrop(s_flDeliverySpot))
	{
		s_iDeliveryUserId = 0; // titan-supply announces and logs the drop
		return Plugin_Stop;
	}
	RoyalDelivery_Cancel("the drop could not land");
	return Plugin_Stop;
}

/** One step of the rising light, and the burst at the top. */
static void RoyalDelivery_DrawFlare()
{
	float from[3], to[3];
	from = s_flDeliverySpot;
	to = s_flDeliverySpot;
	from[2] += s_flDeliveryRise * float(s_iDeliveryTicks - 1) / float(DELIVERY_FLARE_TICKS);
	to[2] += s_flDeliveryRise * float(s_iDeliveryTicks) / float(DELIVERY_FLARE_TICKS);
	TE_SetupBeamPoints(from, to, g_iBeamSprite, g_iHaloSprite, 0, 0, 1.0, 6.0, 6.0, 0, 0.0, { 255, 60, 30, 255 }, 0);
	TE_SendToAll();
	bool top = s_iDeliveryTicks == DELIVERY_FLARE_TICKS;
	TE_SetupGlowSprite(to, g_iHaloSprite, top ? 2.5 : 0.2, top ? 4.0 : 1.5, 255);
	TE_SendToAll();
	if (top)
	{
		Cons_Particle(to, "ExplosionCore_MidAir", 3.0);
		EmitAmbientSound(DELIVERY_BURST_SOUND, to, SOUND_FROM_WORLD, SNDLEVEL_GUNFIRE);
	}
}

/** The drop on its way does not come: the caller gets the item back and the wait starts over. */
static void RoyalDelivery_Cancel(const char[] why)
{
	if (s_iDeliveryUserId == 0)
	{
		return;
	}
	int client = GetClientOfUserId(s_iDeliveryUserId);
	s_iDeliveryUserId = 0;
	s_iDeliveryAt = 0;
	delete s_hDeliveryTimer;
	if (!Cons_IsHuman(client))
	{
		LogMessage("Royal Delivery: %s; the caller left, no refund", why);
		return;
	}
	LogMessage("Royal Delivery: %L refunded (%s)", client, why);
	Results_Undelivered(client, s_sDeliveryEvent, ROYALDELIVERY_FUNCTION);
}

// ---- Loot Radar (#281) ----

static bool LootRadar_CheckUsable(int client)
{
	if (!Spectacle_HasNative(RADAR_NATIVE))
	{
		Titan_PrintPlain(client, "\x07FF4040Loot Radars are not available on this server right now. The item was not consumed.");
		return false;
	}
	if (s_hRadarTimer[client] != null)
	{
		Titan_PrintPlain(client, "\x07FF4040Your Loot Radar is still running. The item was not consumed.");
		return false;
	}
	return true;
}

static bool LootRadar_Start(int client)
{
	if (s_hRadarTimer[client] != null || !Spectacle_HasNative(RADAR_NATIVE) || !TitanSupply_RevealLoot(client, RADAR_SECONDS))
	{
		return false;
	}
	s_hRadarTimer[client] = CreateTimer(RADAR_SECONDS, Timer_LootRadar, client, TIMER_FLAG_NO_MAPCHANGE);
	EmitSoundToClient(client, RADAR_SOUND);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used a \x0700CED1Loot Radar\x01: they see every pickup on the map for %d seconds!", name,
		RoundToFloor(RADAR_SECONDS));
	LogMessage("Loot Radar: %L sees all loot for %.0f seconds", client, RADAR_SECONDS);
	return true;
}

public Action Timer_LootRadar(Handle timer, int client)
{
	s_hRadarTimer[client] = null; // titan-supply stops at the same time by itself
	Titan_PrintPlain(client, "Your \x0700CED1Loot Radar\x01 wore off.");
	return Plugin_Stop;
}

static void LootRadar_End(int client)
{
	if (s_hRadarTimer[client] == null)
	{
		return;
	}
	delete s_hRadarTimer[client];
	if (IsClientInGame(client) && Spectacle_HasNative(RADAR_NATIVE))
	{
		TitanSupply_RevealLoot(client, 0.0);
	}
}

// ---- Emote Enlarger (#275) ----

static bool EmoteEnlarger_CheckUsable(int client)
{
	if (!Spectacle_HasNative(ENLARGER_NATIVE))
	{
		Titan_PrintPlain(client, "\x07FF4040Emote Enlargers are not available on this server right now. The item was not consumed.");
		return false;
	}
	if (s_hEnlargerTimer[client] != null)
	{
		Titan_PrintPlain(client, "\x07FF4040Your Emote Enlarger is still running. The item was not consumed.");
		return false;
	}
	return true;
}

static bool EmoteEnlarger_Start(int client)
{
	if (s_hEnlargerTimer[client] != null || !Spectacle_HasNative(ENLARGER_NATIVE))
	{
		return false;
	}
	TitanEffects_EnlargeEmote(client, ENLARGER_SECONDS);
	s_hEnlargerTimer[client] = CreateTimer(ENLARGER_SECONDS, Timer_EmoteEnlarger, client, TIMER_FLAG_NO_MAPCHANGE);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used an \x07FF69B4Emote Enlarger\x01: their emotes are twice as large for %d minutes!", name,
		RoundToFloor(ENLARGER_SECONDS / 60.0));
	LogMessage("Emote Enlarger: %L has large emotes for %.0f seconds", client, ENLARGER_SECONDS);
	return true;
}

public Action Timer_EmoteEnlarger(Handle timer, int client)
{
	s_hEnlargerTimer[client] = null; // titan-effects stops at the same time by itself
	Titan_PrintPlain(client, "Your \x07FF69B4Emote Enlarger\x01 wore off.");
	return Plugin_Stop;
}

static void EmoteEnlarger_End(int client)
{
	if (s_hEnlargerTimer[client] == null)
	{
		return;
	}
	delete s_hEnlargerTimer[client];
	if (Cons_IsHuman(client) && Spectacle_HasNative(ENLARGER_NATIVE))
	{
		TitanEffects_EnlargeEmote(client, 0.0);
	}
}

// ---- clean up ----

/** Death and respawn end the Loot Radar. The flare is already up and the emotes stay large. */
public void Spectacle_OnSpawnOrDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0 && !(StrEqual(name, "player_death") && (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER)))
	{
		LootRadar_End(client);
	}
}

public void Spectacle_OnRoundEdge(Event event, const char[] name, bool dontBroadcast)
{
	Spectacle_EndRound();
}

/** What does not outlive a round. A wheel or drop that did nothing yet is refunded. */
static void Spectacle_EndRound()
{
	SpinWheel_End("the round ended");
	RoyalDelivery_Cancel("the round ended");
	for (int client = 1; client <= MaxClients; client++)
	{
		LootRadar_End(client);
	}
}

/** Disconnect. A drop on its way still lands. */
void Spectacle_ResetClient(int client)
{
	LootRadar_End(client);
	EmoteEnlarger_End(client);
}

/** Map end: TIMER_FLAG_NO_MAPCHANGE already closed the timers. The server-wide waits go on. */
void Spectacle_OnMapEnd()
{
	SpinWheel_OnMapEnd();
	s_iDeliveryUserId = 0;
	s_hDeliveryTimer = null;
	for (int client = 1; client <= MaxClients; client++)
	{
		s_hRadarTimer[client] = null;
		s_hEnlargerTimer[client] = null;
	}
}

/** Plugin unload: nothing of these items stays on. */
void Spectacle_RemoveAll()
{
	Spectacle_EndRound();
	for (int client = 1; client <= MaxClients; client++)
	{
		EmoteEnlarger_End(client);
	}
}

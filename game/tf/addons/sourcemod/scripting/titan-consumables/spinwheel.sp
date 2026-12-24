// titan-consumables: Spin the Wheel (titantf/titan#291), called by spectacle.sp.
// TF2's own wheel_of_doom (Merasmus' Wheel of Fate) appears in front of the
// user, spins for about seven seconds and then applies one of its effects to
// every living player: ÜberCharge, crits, speed, high jumps, a big or a small
// head, low gravity or a dance, and one time in nine something bad (fire, Jarate
// rain or ghosts). One per SPINWHEEL_COOLDOWN on a server. Refused on maps that
// have a wheel of their own.
//
// Two effects need points only Valve's Halloween maps have, and a dance without
// any puts Merasmus at an invalid place. The wheel fires OnEffectApplied right
// before it applies the effect, so the points are made then: everyone dances
// where they stand, and Jarate falls from above them. Ghosts come only on some
// Halloween maps; when they stay away the wheel spins again.
//
// The server XP meter of titan-seasonal (#127) brings the same wheel through
// TitanConsumables_SpinWheel, near a random player. Nobody paid for that one, so
// nothing is refunded: TitanConsumables_OnWheelFailed tells when no effect came.

#define SPINWHEEL_ENTITY "wheel_of_doom"
#define SPINWHEEL_MODEL "models/props_lakeside_event/buff_plane.mdl"
#define SPINWHEEL_SPIRAL "models/props_lakeside_event/wof_plane2.mdl" // the entity asks for it as it spawns
#define SPINWHEEL_MERASMUS "models/bots/merasmus/merasmus.mdl"        // he joins the dance
#define SPINWHEEL_COOLDOWN 300   // seconds between two on one server
#define SPINWHEEL_SECONDS 15.0   // the longest an effect lasts
#define SPINWHEEL_TICK 0.25
#define SPINWHEEL_SPIN 7.5       // the effect comes 6.75 s after the start; later than this it never comes
#define SPINWHEEL_LOOK 0.6       // then the look whether it does something (the dance needs a dancer by 1.5 s)
#define SPINWHEEL_SPINS 4        // most spins of one use
#define SPINWHEEL_BAD 1          // m_nHalloweenEffect of fire, Jarate rain and ghosts
#define SPINWHEEL_LOW_GRAVITY 0.25
#define SPINWHEEL_DISTANCE 220.0 // in front of the user
#define SPINWHEEL_HEIGHT 60.0    // above their eyes
#define SPINWHEEL_CLOUD 220.0    // how far above a player's eyes the Jarate starts

static bool s_bWheelModel;    // this server has the wheel's model
static int s_iWheelAt;        // GetTime() of the last use (0 = never)
static int s_iWheel = INVALID_ENT_REFERENCE;
static bool s_bWheelOn;       // a wheel of ours is at work
static int s_iWheelUserId;    // who spun it (0 = the XP meter)
static char s_sWheelEvent[SPECTACLE_EVENT_LEN]; // the consume to refund
static bool s_bWheelDone;     // an effect came: no refund any more
static int s_iWheelSpins;
static float s_flWheelSpunAt;
static float s_flWheelEffectAt; // 0.0 while it spins
static bool s_bWheelLooked;
static Handle s_hWheelTimer;
static ArrayList s_hWheelPoints; // references of the points for the dance and the Jarate
static GlobalForward s_hWheelFailed;

void SpinWheel_Init()
{
	s_hWheelPoints = new ArrayList();
	s_hWheelFailed = new GlobalForward("TitanConsumables_OnWheelFailed", ET_Ignore);
}

void SpinWheel_Precache()
{
	s_bWheelModel = FileExists(SPINWHEEL_MODEL, true);
	if (s_bWheelModel)
	{
		PrecacheModel(SPINWHEEL_MODEL);
		PrecacheModel(SPINWHEEL_SPIRAL);
		PrecacheModel(SPINWHEEL_MERASMUS);
	}
}

/** Refusals before the consume: the item is not spent. */
bool SpinWheel_CheckUsable(int client)
{
	if (!s_bWheelModel)
	{
		Titan_PrintPlain(client, "\x07FF4040The Wheel of Fate is not available on this server right now. The item was not consumed.");
	}
	else if (s_bWheelOn)
	{
		Titan_PrintPlain(client, "\x07FF4040The Wheel of Fate is still at work. The item was not consumed.");
	}
	else if (FindEntityByClassname(-1, SPINWHEEL_ENTITY) != -1)
	{
		Titan_PrintPlain(client, "\x07FF4040This map has a Wheel of Fate of its own. The item was not consumed.");
	}
	else if (Spectacle_WaitLeft(s_iWheelAt, SPINWHEEL_COOLDOWN) > 0)
	{
		Cons_PrintCooldown(client, "Wheel of Fate", Spectacle_WaitLeft(s_iWheelAt, SPINWHEEL_COOLDOWN));
	}
	else
	{
		return true;
	}
	return false;
}

/** Confirmed consume. False = refund. */
bool SpinWheel_Start(int client, const char[] eventId)
{
	float pos[3];
	if (!SpinWheel_Begin(client, pos))
	{
		return false;
	}
	s_iWheelUserId = GetClientUserId(client);
	strcopy(s_sWheelEvent, sizeof(s_sWheelEvent), eventId);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used \x07B36BFFSpin the Wheel\x01: the Wheel of Fate picks one effect for everyone!", name);
	LogMessage("Spin the Wheel: %L spun it at %.0f %.0f %.0f", client, pos[0], pos[1], pos[2]);
	return true;
}

/** bool TitanConsumables_WheelFits(): the wheel can come on this server and map. Declared by its caller, titan-seasonal/xpmeter.sp. */
public any Native_WheelFits(Handle plugin, int numParams)
{
	return s_bWheelModel && Gamemode_SharedCheatRules() && (s_bWheelOn || FindEntityByClassname(-1, SPINWHEEL_ENTITY) == -1);
}

/** bool TitanConsumables_SpinWheel(): the server's own wheel, near a random player. False when it cannot come now. */
public any Native_SpinWheel(Handle plugin, int numParams)
{
	if (!Gamemode_SharedCheatRules() || !Gamemode_IsRoundActive())
	{
		return false;
	}
	int client = SpinWheel_PickPlayer();
	float pos[3];
	if (client == 0 || !SpinWheel_Begin(client, pos))
	{
		return false;
	}
	s_iWheelUserId = 0;
	s_sWheelEvent[0] = '\0';
	LogMessage("Spin the Wheel: the server spun it at %.0f %.0f %.0f, near %L", pos[0], pos[1], pos[2], client);
	return true;
}

/** A random living player to put the server's wheel in front of, outside the spawn rooms if there is one. 0 = nobody. */
static int SpinWheel_PickPlayer()
{
	int inside = 0;
	int outside = 0;
	int insideCount = 0;
	int outsideCount = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!Cons_IsHuman(i) || !IsPlayerAlive(i) || GetClientTeam(i) < 2)
		{
			continue;
		}
		if (Warp_InSpawnRoom(i))
		{
			insideCount++;
			if (GetRandomInt(1, insideCount) == 1)
			{
				inside = i;
			}
			continue;
		}
		outsideCount++;
		if (GetRandomInt(1, outsideCount) == 1)
		{
			outside = i;
		}
	}
	return outside != 0 ? outside : inside;
}

/** Puts the wheel in front of `client` at `pos` and spins it. False when it cannot come now. */
static bool SpinWheel_Begin(int client, float pos[3])
{
	if (!s_bWheelModel || s_bWheelOn || Spectacle_WaitLeft(s_iWheelAt, SPINWHEEL_COOLDOWN) > 0
		|| FindEntityByClassname(-1, SPINWHEEL_ENTITY) != -1 || !Cons_HasRoom())
	{
		return false; // someone else was faster, or the server is full
	}
	int wheel = CreateEntityByName(SPINWHEEL_ENTITY);
	if (wheel == -1)
	{
		return false;
	}
	float angles[3];
	SpinWheel_Place(client, pos, angles);
	DispatchKeyValueVector(wheel, "origin", pos);
	DispatchKeyValueVector(wheel, "angles", angles);
	DispatchKeyValueFloat(wheel, "effect_duration", SPINWHEEL_SECONDS);
	DispatchKeyValue(wheel, "has_spiral", "0");
	DispatchSpawn(wheel);
	if (!IsValidEntity(wheel))
	{
		return false;
	}
	HookSingleEntityOutput(wheel, "OnEffectApplied", SpinWheel_OnEffect);
	s_iWheel = EntIndexToEntRef(wheel);
	s_iWheelAt = GetTime();
	s_bWheelOn = true;
	s_bWheelDone = false;
	s_iWheelSpins = 0;
	SpinWheel_Spin(wheel);
	s_hWheelTimer = CreateTimer(SPINWHEEL_TICK, Timer_SpinWheel, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	return true;
}

/** In front of the user, above their eyes and facing them. It is not solid. */
static void SpinWheel_Place(int client, float pos[3], float angles[3])
{
	float eye[3], look[3], dir[3], to[3];
	GetClientEyePosition(client, eye);
	GetClientEyeAngles(client, look);
	look[0] = 0.0;
	look[2] = 0.0;
	GetAngleVectors(look, dir, NULL_VECTOR, NULL_VECTOR);
	for (int i = 0; i < 3; i++)
	{
		to[i] = eye[i] + dir[i] * SPINWHEEL_DISTANCE;
	}
	SpinWheel_Reach(eye, to, pos);
	to = pos;
	to[2] += SPINWHEEL_HEIGHT;
	SpinWheel_Reach(pos, to, pos);
	angles[0] = 0.0;
	angles[1] = look[1] + 180.0;
	angles[2] = 0.0;
}

/** `out` = the way from `from` to `to`, a tenth short of a wall in between. */
static void SpinWheel_Reach(const float from[3], const float to[3], float out[3])
{
	TR_TraceRayFilter(from, to, MASK_SOLID_BRUSHONLY, RayType_EndPoint, Cons_TraceIgnorePlayers);
	float part = TR_DidHit() ? TR_GetFraction() * 0.9 : 1.0;
	for (int i = 0; i < 3; i++)
	{
		out[i] = from[i] + (to[i] - from[i]) * part;
	}
}

static void SpinWheel_Spin(int wheel)
{
	s_iWheelSpins++;
	s_flWheelSpunAt = GetGameTime();
	s_flWheelEffectAt = 0.0;
	s_bWheelLooked = false;
	AcceptEntityInput(wheel, "Spin");
}

/** Fired by the wheel right before it applies the effect. */
public void SpinWheel_OnEffect(const char[] output, int caller, int activator, float delay)
{
	if (EntRefToEntIndex(s_iWheel) != caller)
	{
		return;
	}
	s_flWheelEffectAt = GetGameTime();
	int red = 0;
	int blue = 0;
	float pos[3], angles[3], eye[3], cloud[3];
	char name[32];
	// The wheel counts the living players of a team in this order.
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i) || !IsPlayerAlive(i))
		{
			continue;
		}
		bool isRed = GetClientTeam(i) == 2;
		FormatEx(name, sizeof(name), "dance_teleport_%s%d", isRed ? "red" : "blue", isRed ? red : blue);
		if (isRed)
		{
			red++;
		}
		else
		{
			blue++;
		}
		GetClientAbsOrigin(i, pos);
		GetClientEyeAngles(i, angles);
		angles[0] = 0.0;
		angles[2] = 0.0;
		SpinWheel_Point(name, pos, angles);
		GetClientEyePosition(i, eye);
		cloud = eye;
		cloud[2] += SPINWHEEL_CLOUD;
		SpinWheel_Reach(eye, cloud, cloud);
		SpinWheel_Point("spawn_cloud", cloud, angles);
	}
}

/** A named point the wheel looks for. It is not sent to clients and takes no edict. */
static void SpinWheel_Point(const char[] name, const float pos[3], const float angles[3])
{
	int point = CreateEntityByName("logic_relay");
	if (point == -1)
	{
		return;
	}
	DispatchKeyValue(point, "targetname", name);
	DispatchKeyValueVector(point, "origin", pos);
	DispatchKeyValueVector(point, "angles", angles);
	DispatchSpawn(point);
	s_hWheelPoints.Push(point < 0 ? point : EntIndexToEntRef(point)); // without an edict it already is a reference
}

static void SpinWheel_RemovePoints()
{
	for (int i = 0; i < s_hWheelPoints.Length; i++)
	{
		int point = EntRefToEntIndex(s_hWheelPoints.Get(i));
		if (point > MaxClients && IsValidEntity(point))
		{
			RemoveEntity(point);
		}
	}
	s_hWheelPoints.Clear();
}

public Action Timer_SpinWheel(Handle timer)
{
	char why[48];
	int wheel = EntRefToEntIndex(s_iWheel);
	if (!SpinWheel_IsOver(wheel, why, sizeof(why)))
	{
		return Plugin_Continue;
	}
	s_hWheelTimer = null; // this timer ends now; SpinWheel_End must not delete it
	SpinWheel_End(why);
	return Plugin_Stop;
}

/** One look at the running wheel; true with the reason when it is over. */
static bool SpinWheel_IsOver(int wheel, char[] why, int maxlen)
{
	float now = GetGameTime();
	if (wheel <= MaxClients)
	{
		strcopy(why, maxlen, "the wheel is gone");
		return true;
	}
	if (s_flWheelEffectAt == 0.0)
	{
		strcopy(why, maxlen, "no effect came");
		return now > s_flWheelSpunAt + SPINWHEEL_SPIN;
	}
	if (s_bWheelLooked)
	{
		strcopy(why, maxlen, "its time is up");
		return now > s_flWheelEffectAt + SPINWHEEL_SECONDS + 1.0;
	}
	if (now < s_flWheelEffectAt + SPINWHEEL_LOOK)
	{
		return false;
	}
	s_bWheelLooked = true;
	if (!SpinWheel_AnyoneAlive())
	{
		strcopy(why, maxlen, "nobody was alive");
		return true;
	}
	if (!SpinWheel_NoGhosts())
	{
		s_bWheelDone = true;
		return false;
	}
	if (s_iWheelSpins >= SPINWHEEL_SPINS)
	{
		strcopy(why, maxlen, "only ghosts, which cannot come here");
		return true;
	}
	AcceptEntityInput(wheel, "ClearAllEffects");
	GameRules_SetProp("m_nHalloweenEffect", -1);
	SpinWheel_RemovePoints();
	SpinWheel_Spin(wheel);
	return false;
}

static bool SpinWheel_AnyoneAlive()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && IsPlayerAlive(i))
		{
			return true;
		}
	}
	return false;
}

/** The wheel picked something bad, but there is no fire, no Jarate and no ghost: ghosts that cannot come to this map. */
static bool SpinWheel_NoGhosts()
{
	if (GameRules_GetProp("m_nHalloweenEffect") != SPINWHEEL_BAD || FindEntityByClassname(-1, "ghost") != -1)
	{
		return false;
	}
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && IsPlayerAlive(i)
			&& (TF2_IsPlayerInCondition(i, TFCond_OnFire) || TF2_IsPlayerInCondition(i, TFCond_Jarated)))
		{
			return false;
		}
	}
	int jar = -1;
	while ((jar = FindEntityByClassname(jar, "tf_projectile_jar")) != -1)
	{
		if (GetEntPropEnt(jar, Prop_Send, "m_hOwnerEntity") == -1)
		{
			return false; // one of the wheel's; a Sniper's jar has an owner
		}
	}
	return true;
}

/** Time up, round end or unload: the wheel and its effect go. Refunded when no effect came. */
void SpinWheel_End(const char[] why)
{
	if (!s_bWheelOn)
	{
		return;
	}
	bool server = s_iWheelUserId == 0;
	int client = server ? 0 : GetClientOfUserId(s_iWheelUserId);
	s_bWheelOn = false;
	s_iWheelUserId = 0;
	delete s_hWheelTimer;
	int wheel = EntRefToEntIndex(s_iWheel);
	s_iWheel = INVALID_ENT_REFERENCE;
	if (wheel > MaxClients)
	{
		UnhookSingleEntityOutput(wheel, "OnEffectApplied", SpinWheel_OnEffect);
		AcceptEntityInput(wheel, "ClearAllEffects");
		RemoveEntity(wheel);
	}
	SpinWheel_RemovePoints(); // after ClearAllEffects: the Jarate rain keeps using them until then
	GameRules_SetProp("m_nHalloweenEffect", -1); // the effect on the HUD
	if (GameRules_GetPropFloat("m_flGravityMultiplier") == SPINWHEEL_LOW_GRAVITY)
	{
		GameRules_SetPropFloat("m_flGravityMultiplier", 1.0);
	}
	if (s_bWheelDone)
	{
		return;
	}
	s_iWheelAt = 0;
	if (server)
	{
		LogMessage("Spin the Wheel: %s; the server's wheel had no effect", why);
		Call_StartForward(s_hWheelFailed);
		Call_Finish();
		return;
	}
	if (!Cons_IsHuman(client))
	{
		LogMessage("Spin the Wheel: %s; the user left, no refund", why);
		return;
	}
	LogMessage("Spin the Wheel: %L refunded (%s)", client, why);
	Results_Undelivered(client, s_sWheelEvent, SPINWHEEL_FUNCTION);
}

/** Map end: the entities go with the map and the timer is closed. The server-wide wait goes on. */
void SpinWheel_OnMapEnd()
{
	s_iWheel = INVALID_ENT_REFERENCE;
	s_bWheelOn = false;
	s_iWheelUserId = 0;
	s_hWheelTimer = null;
	s_hWheelPoints.Clear();
}

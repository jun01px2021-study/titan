// titan-legends: the neutral legends of a normal server (#862). No robots
// fight there, so the plugin brings its own: every titan_legends_normal_interval
// seconds (shorter with more humans, scale.sp) with at least
// titan_legends_normal_min_humans humans in a team, one at a time from the
// cadence, it adds a TFBot (tf_bot_add, on the team with fewer players) and
// promotes it to an awake legend (Spawn_Promote) near a control point, flag or
// cart, away from the spawns. Only on maps with a nav mesh, in CTF, CP, KOTH
// and payload rounds that are running, and in no titan-modes mode but those of
// titan_legends_normal_modes (neutral-place.sp).
// Admins and Legend Eggs may bring more at once (#1080), each with its own bot
// (TitanLegend0 .. 7), up to titan_legends_max_active legends out or coming.
//
// Neutral, server side only (no client files, no cheats; neutral-fight.sp):
// - Both teams hurt it: while one is out the server turns mp_friendlyfire on
//   (quietly) and blocks every hit between two players or buildings of the
//   same team that does not involve a legend (Legends_NeutralBlocks), so
//   bullets, melee, projectiles, flames, afterburn, bleed and sentries of both
//   teams land on it and nothing else changes. Friendly fire goes back to
//   what it was when the last neutral legend leaves.
// - It hunts players of both teams (neutral-hunt.sp, #1960): each second it takes
//   the side opposite its target (Legends_NeutralSide: at most every 4 s; with
//   nobody, it changes sides every 20 s), each legend on its own. The side change is a
//   real, silent team change (#1079), so its own sentries go with it.
// - It cannot capture, carry or return the intelligence, block a capture,
//   resupply or be healed (attributes in spawn.sp); its side never wins by it.
// - It does not camp: standing still for 20 s, or 10 s near a spawn point, it
//   moves to another place. It leaves at the round end, at a map change
//   and when the plugin unloads; its bot is kicked and the bot quota put back
//   when no legend bot is left.

#define NEUTRAL_BOT_NAME        "TitanLegend"
#define NEUTRAL_CHECK_SECONDS   15.0
#define NEUTRAL_ADD_TIMEOUT     20.0

static ConVar s_cvNeutralInterval;
static ConVar s_cvNeutralMinHumans;

/* The bots of the neutral legends, one request each: asked for, connected, promoted. */
static bool s_bReqUsed[MAX_LEGENDS_ACTIVE];
static bool s_bReqAdding[MAX_LEGENDS_ACTIVE];
static float s_fReqAddedAt[MAX_LEGENDS_ACTIVE];
static int s_iReqUserId[MAX_LEGENDS_ACTIVE];
static bool s_bReqWantPromote[MAX_LEGENDS_ACTIVE];
static Legend s_ReqLegend[MAX_LEGENDS_ACTIVE];
/** What the legend's fight reports (LEGENDS_ORIGIN_*: the cadence, an admin's test, a Legend Egg). */
static int s_iReqOrigin[MAX_LEGENDS_ACTIVE];
static bool s_bReqCadence[MAX_LEGENDS_ACTIVE];
static bool s_bReqHasPoint[MAX_LEGENDS_ACTIVE];
static float s_fReqPoint[MAX_LEGENDS_ACTIVE][3];
/** The egg user (userid) and egg slot of a Legend Egg request (egg.sp Neutral_TagEgg). */
static int s_iReqEggUserId[MAX_LEGENDS_ACTIVE];
static int s_iReqEggSlot[MAX_LEGENDS_ACTIVE];
/** The request Neutral_Start made last (-1 none). */
static int s_iReqLast = -1;
/** GetEngineTime() when the last cadence legend left, or the map started. */
static float s_fNeutralLastGone;
static Handle s_hNeutralTimer;

void Neutral_Init()
{
	s_cvNeutralInterval = CreateConVar("titan_legends_normal_interval", "900", "Seconds between neutral legends on a normal (non-MvM) server, shorter with more humans (0 = none unless an admin spawns one)", _, true, 0.0);
	s_cvNeutralMinHumans = CreateConVar("titan_legends_normal_min_humans", "6", "Fewest humans on RED and BLU together for a neutral legend to come on a normal server", _, true, 0.0);
	g_cvNeutralModes = CreateConVar("titan_legends_normal_modes", "x1000 class-wars randomizer halloween winter", "titan-modes ids (space separated) where the neutral legend also comes; with no mode it always may");
	HookEvent("player_spawn", Neutral_OnPlayerSpawn);
	HookEvent("player_team", Neutral_OnPlayerTeamPre, EventHookMode_Pre);
	NeutralBoard_Init();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			Neutral_OnClientPutInServer(client);
		}
	}
	char classname[64];
	int count = GetMaxEntities();
	for (int entity = MaxClients + 1; entity < count; entity++)
	{
		if (IsValidEntity(entity) && GetEntityClassname(entity, classname, sizeof(classname)))
		{
			Neutral_OnEntityCreated(entity, classname);
		}
	}
}

/** `userid` is the bot of a neutral legend (coming or out). */
stock bool Neutral_IsLegendBot(int userid)
{
	return userid != 0 && Neutral_FindReq(userid) != -1;
}

/** Seconds between neutral legends for the humans now. */
float Neutral_Interval()
{
	return Scale_Interval(s_cvNeutralInterval.FloatValue);
}

void Neutral_OnMapStart()
{
	NeutralBoard_OnMapStart();
	TitanSpots_OnMapStart();
	for (int i = 0; i < MAX_LEGENDS_ACTIVE; i++)
	{
		s_bReqUsed[i] = false;
	}
	s_iReqLast = -1;
	s_fNeutralLastGone = GetEngineTime();
	s_hNeutralTimer = CreateTimer(NEUTRAL_CHECK_SECONDS, Timer_NeutralCheck, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

/** Map end and plugin end: every bot goes, the quota and friendly fire go back. */
void Neutral_Shutdown()
{
	s_hNeutralTimer = null;
	NeutralBoard_PutBack();
	for (int i = 0; i < MAX_LEGENDS_ACTIVE; i++)
	{
		if (!s_bReqUsed[i])
		{
			continue;
		}
		if (s_bReqAdding[i] || s_bReqWantPromote[i])
		{
			Neutral_EggLost(i);
		}
		int bot = GetClientOfUserId(s_iReqUserId[i]);
		s_bReqUsed[i] = false;
		if (bot != 0 && IsClientInGame(bot) && IsFakeClient(bot))
		{
			KickClient(bot, "%s", "The legend left");
		}
	}
	Guest_Shutdown();
	Neutral_RestoreFriendlyFire();
	Neutral_RestoreQuota();
}

/** The request whose bot has this userid, -1 when none. */
static int Neutral_FindReq(int userid)
{
	for (int i = 0; i < MAX_LEGENDS_ACTIVE; i++)
	{
		if (s_bReqUsed[i] && s_iReqUserId[i] == userid)
		{
			return i;
		}
	}
	return -1;
}

void Neutral_OnClientPutInServer(int client)
{
	SDKHook(client, SDKHook_OnTakeDamage, Neutral_OnTakeDamage);
	if (!IsFakeClient(client))
	{
		return;
	}
	char name[MAX_NAME_LENGTH], wanted[32];
	GetClientName(client, name, sizeof(name));
	for (int i = 0; i < MAX_LEGENDS_ACTIVE; i++)
	{
		FormatEx(wanted, sizeof(wanted), "%s%d", NEUTRAL_BOT_NAME, i);
		if (!s_bReqUsed[i] || !s_bReqAdding[i] || StrContains(name, wanted) == -1)
		{
			continue;
		}
		s_bReqAdding[i] = false;
		s_iReqUserId[i] = GetClientUserId(client);
		s_bReqWantPromote[i] = true;
		Neutral_PinQuota();
		return;
	}
}

void Neutral_OnDisconnect(int client)
{
	NeutralBoard_OnDisconnect(client);
	int i = Neutral_FindReq(GetClientUserId(client));
	if (i == -1)
	{
		return;
	}
	if (s_bReqWantPromote[i])
	{
		Neutral_EggLost(i); // the bot left before it became the legend
	}
	s_bReqUsed[i] = false;
	Neutral_RestoreQuotaIfDone();
}

/** Neutral legends on their way: a bot asked for or joined that is not a legend yet. */
int Neutral_ComingCount()
{
	int count = 0;
	for (int i = 0; i < MAX_LEGENDS_ACTIVE; i++)
	{
		if (s_bReqUsed[i] && (s_bReqAdding[i] || s_bReqWantPromote[i]))
		{
			count++;
		}
	}
	return count;
}

/** egg.sp: the request Neutral_Start just made is a Legend Egg's (its user's userid and the egg slot). */
void Neutral_TagEgg(int userid, int eggSlot)
{
	if (s_iReqLast != -1 && s_bReqUsed[s_iReqLast])
	{
		s_iReqEggUserId[s_iReqLast] = userid;
		s_iReqEggSlot[s_iReqLast] = eggSlot;
	}
}

/** The legend of a Legend Egg will not come: egg.sp gives the egg back. */
static void Neutral_EggLost(int i)
{
	if (s_iReqOrigin[i] == LEGENDS_ORIGIN_EGG)
	{
		s_iReqOrigin[i] = LEGENDS_ORIGIN_POOL;
		Egg_OnFailed(s_iReqEggUserId[i], s_iReqEggSlot[i]);
	}
}

/* ------------------------------- the cadence ------------------------------- */

public Action Timer_NeutralCheck(Handle timer)
{
	if (timer != s_hNeutralTimer)
	{
		return Plugin_Stop;
	}
	Neutral_Check();
	return Plugin_Continue;
}

/** The cadence's own legend is out or coming (the cadence brings one at a time). */
static bool Neutral_CadenceBusy()
{
	for (int i = 0; i < MAX_LEGENDS_ACTIVE; i++)
	{
		if (s_bReqUsed[i] && s_bReqCadence[i])
		{
			return true;
		}
	}
	return false;
}

static void Neutral_Check()
{
	float now = GetEngineTime();
	for (int i = 0; i < MAX_LEGENDS_ACTIVE; i++)
	{
		if (!s_bReqUsed[i])
		{
			continue;
		}
		if (s_bReqAdding[i] && now - s_fReqAddedAt[i] > NEUTRAL_ADD_TIMEOUT)
		{
			LogMessage("Neutral legend: the bot did not join within %.0f s (bot quota or slots?)", NEUTRAL_ADD_TIMEOUT);
			Neutral_EggLost(i);
			s_bReqUsed[i] = false;
			Neutral_RestoreQuotaIfDone();
		}
		else if (s_bReqWantPromote[i] && now - s_fReqAddedAt[i] > NEUTRAL_ADD_TIMEOUT * 2.0)
		{
			// Joined but never spawned (a full team, a stuck spawn): give up on it.
			Neutral_EggLost(i);
			Neutral_KickBot(i);
		}
	}
	if (g_bRobotServer || Neutral_CadenceBusy() || !g_bAttrib
		|| Legends_ActiveCount() + Neutral_ComingCount() >= Legends_MaxActive())
	{
		return;
	}
	// A scheduled raid here (#383, raids.sp): the next one comes a minute after the last left.
	if (!Legends_NormalDue(now - s_fNeutralLastGone, Raids_Interval(Neutral_Interval()), Legends_CountHumans(), Raids_MinHumans(s_cvNeutralMinHumans.IntValue), false))
	{
		return;
	}
	char reason[96];
	if (!Neutral_MapAllows(reason, sizeof(reason)))
	{
		return;
	}
	Legend legend;
	if (!Poll_Pick(legend)) // none standing: a beaten one stays beaten (#1975)
	{
		return;
	}
	if (!Neutral_Start(legend, LEGENDS_ORIGIN_POOL, NULL_VECTOR, false, reason, sizeof(reason)))
	{
		LogMessage("Neutral legend not started: %s", reason);
		return;
	}
	s_bReqCadence[s_iReqLast] = true;
}

/**
 * Bring a neutral legend: add its bot (promoted when it spawns). `usePoint`:
 * it appears at `point` (an admin's or egg user's aim), else near a
 * player to hunt. `origin`: what its fight reports (LEGENDS_ORIGIN_*, admin.sp).
 * False with the reason when it cannot (the cap of titan_legends_max_active
 * counts the legends out and the bots coming).
 */
bool Neutral_Start(const Legend legend, int origin, const float point[3], bool usePoint, char[] reason, int maxlen)
{
	if (g_bRobotServer)
	{
		strcopy(reason, maxlen, "robot servers spawn their legend from the wave");
		return false;
	}
	if (Legends_CapReached(reason, maxlen))
	{
		return false;
	}
	int req = -1;
	for (int i = 0; i < MAX_LEGENDS_ACTIVE; i++)
	{
		if (!s_bReqUsed[i])
		{
			req = i;
			break;
		}
	}
	if (req == -1)
	{
		strcopy(reason, maxlen, "every legend bot slot is taken");
		return false;
	}
	char cls[16];
	Legends_BotClassName(legend.classType, cls, sizeof(cls));
	if (cls[0] == '\0')
	{
		strcopy(reason, maxlen, "the legend has no class");
		return false;
	}
	int team = Neutral_FewerTeam();
	Guest_SendAll("a Legend is coming"); // the special robots never share the map with one (#1589)
	Neutral_HoldQuota();
	s_bReqUsed[req] = true;
	s_bReqAdding[req] = true;
	s_fReqAddedAt[req] = GetEngineTime();
	s_iReqUserId[req] = 0;
	s_bReqWantPromote[req] = false;
	s_ReqLegend[req] = legend;
	s_iReqOrigin[req] = origin;
	s_bReqCadence[req] = false;
	s_iReqEggUserId[req] = 0;
	s_iReqEggSlot[req] = 0;
	s_bReqHasPoint[req] = usePoint;
	if (usePoint)
	{
		s_fReqPoint[req][0] = point[0];
		s_fReqPoint[req][1] = point[1];
		s_fReqPoint[req][2] = point[2];
	}
	s_iReqLast = req;
	ServerCommand("tf_bot_add 1 %s %s expert %s%d", cls, team == 3 ? "blue" : "red", NEUTRAL_BOT_NAME, req);
	return true;
}

/** The team a neutral bot joins: the one with fewer players, other neutral bots not counted. */
int Neutral_FewerTeam()
{
	int red = 0, blu = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || NeutralLog_IsLegendBot(client))
		{
			continue;
		}
		int side = GetClientTeam(client);
		if (side == 2)
		{
			red++;
		}
		else if (side == 3)
		{
			blu++;
		}
	}
	return Legends_NeutralStartTeam(red, blu);
}

public void Neutral_OnPlayerSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int userid = event.GetInt("userid");
	int i = Neutral_FindReq(userid);
	if (i == -1 || !s_bReqWantPromote[i] || Legends_SlotOfUserId(userid) != -1)
	{
		return;
	}
	CreateTimer(0.2, Timer_NeutralPromote, userid, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_NeutralPromote(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	int i = Neutral_FindReq(userid);
	if (client == 0 || i == -1 || !s_bReqWantPromote[i] || Legends_SlotOfUserId(userid) != -1)
	{
		return Plugin_Stop;
	}
	if (!IsPlayerAlive(client) || !g_bAttrib)
	{
		return Plugin_Stop;
	}
	s_bReqWantPromote[i] = false;
	float spot[3];
	if (s_bReqHasPoint[i])
	{
		TeleportEntity(client, s_fReqPoint[i], NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
	}
	else if (Neutral_FindSpot(client, spot))
	{
		TeleportEntity(client, spot, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
	}
	if (!Spawn_Promote(client, s_ReqLegend[i], s_iReqOrigin[i]))
	{
		// No free slot (it cannot happen under the cap): the egg goes back, the bot goes.
		Neutral_EggLost(i);
		Neutral_KickBot(i);
	}
	return Plugin_Stop;
}

/** Spawn_Promote: the legend is a neutral one on a normal server. */
void Neutral_OnPromoted(int client)
{
	if (g_bRobotServer)
	{
		return;
	}
	Neutral_ResetMoves(client);
	Neutral_ForceFriendlyFire();
}

/** Spawn_Clear: the neutral legend of bot `userid` left (killed, despawned, round end); its bot goes. */
void Neutral_OnCleared(int userid)
{
	if (!Neutral_IsActive())
	{
		Neutral_RestoreFriendlyFire();
	}
	int i = Neutral_FindReq(userid);
	if (i == -1)
	{
		return;
	}
	if (s_bReqCadence[i])
	{
		s_fNeutralLastGone = GetEngineTime();
	}
	// After the death event and the weapon drop have run.
	CreateTimer(1.0, Timer_NeutralKick, userid, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_NeutralKick(Handle timer, int userid)
{
	int i = Neutral_FindReq(userid);
	if (i != -1 && Legends_SlotOfUserId(userid) == -1)
	{
		Neutral_KickBot(i);
	}
	return Plugin_Stop;
}

static void Neutral_KickBot(int i)
{
	s_bReqWantPromote[i] = false;
	int bot = GetClientOfUserId(s_iReqUserId[i]);
	if (bot != 0 && IsClientInGame(bot) && IsFakeClient(bot))
	{
		KickClient(bot, "%s", "The legend left");
		return; // Neutral_OnDisconnect frees the request and puts the quota back
	}
	s_bReqUsed[i] = false;
	Neutral_RestoreQuotaIfDone();
}

/** The quota goes back once no legend or guest bot is left or coming. */
void Neutral_RestoreQuotaIfDone()
{
	if (Guest_Count() > 0 || Neutral_QuotaIsLent())
	{
		return;
	}
	for (int i = 0; i < MAX_LEGENDS_ACTIVE; i++)
	{
		if (s_bReqUsed[i])
		{
			return;
		}
	}
	Neutral_RestoreQuota();
}

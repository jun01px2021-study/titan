// titan-legends: guest robots of a normal server (#1589). Another plugin
// (titan-mvm's special robots, charge-guest.sp) asks for one with
// TitanLegends_AddGuest; this file brings its bot the way a neutral legend
// comes (neutral.sp) and keeps it neutral the same way: both teams can hurt
// it, it hunts both, it cannot touch an objective or resupply, it does not
// camp, and the server log calls it <Neutral>. What the robot is (health,
// look, name, XP) is the other plugin's: TitanLegends_OnGuestSpawned.
//
// - Never with a legend: a guest is refused while one is out or coming, and
//   every guest leaves the moment a legend is on its way (Neutral_Start).
//   Guests never count as legends, so they never take a legend's place.
// - All guests share one side, so several never fight each other (guest-move.sp).
// - A guest leaves when it dies, when its plugin says so, at the round end, at
//   a map change and when a plugin unloads. One log line says why.

#define GUEST_BOT_NAME        "TitanRobot"
#define GUEST_MAX             8
#define GUEST_ADD_TIMEOUT     20.0
#define GUEST_SPAWN_TIMEOUT   40.0

/** The normal size robot of each class (TFClassType). */
static const char s_sGuestModels[][] =
{
	"",
	"models/bots/scout/bot_scout.mdl",
	"models/bots/sniper/bot_sniper.mdl",
	"models/bots/soldier/bot_soldier.mdl",
	"models/bots/demo/bot_demo.mdl",
	"models/bots/medic/bot_medic.mdl",
	"models/bots/heavy/bot_heavy.mdl",
	"models/bots/pyro/bot_pyro.mdl",
	"models/bots/spy/bot_spy.mdl",
	"models/bots/engineer/bot_engineer.mdl"
};

/* The bots of the guests, one request each: asked for, connected, spawned, on its way out. */
static bool s_bGuestUsed[GUEST_MAX];
static bool s_bGuestAdding[GUEST_MAX];
static bool s_bGuestWaiting[GUEST_MAX];
static bool s_bGuestLeaving[GUEST_MAX];
static float s_fGuestAddedAt[GUEST_MAX];
static int s_iGuestClient[GUEST_MAX];
static int s_iGuestClass[GUEST_MAX];
static int s_iGuestTag[GUEST_MAX];
/** The request of each client plus one, 0 when it is no guest. */
static int s_iGuestReq[MAXPLAYERS + 1];
/** The client is a guest that is out: spawned, alive, in play. */
static bool s_bGuestOut[MAXPLAYERS + 1];
static GlobalForward s_hGuestSpawned;

void Guest_RegisterNatives()
{
	CreateNative("TitanLegends_AddGuest", Native_AddGuest);
	CreateNative("TitanLegends_RemoveGuest", Native_RemoveGuest);
	CreateNative("TitanLegends_GuestCount", Native_GuestCount);
	CreateNative("TitanLegends_CanAddGuest", Native_CanAddGuest); // neutral-bots.sp
	CreateNative("TitanLegends_HoldBotQuota", Native_HoldBotQuota);
	s_hGuestSpawned = new GlobalForward("TitanLegends_OnGuestSpawned", ET_Ignore, Param_Cell, Param_Cell);
}

void Guest_Init()
{
	HookEvent("player_spawn", Guest_OnPlayerSpawn);
	HookEvent("player_death", Guest_OnPlayerDeath);
	HookEvent("teamplay_round_win", Guest_OnRoundWin, EventHookMode_PostNoCopy);
	CreateTimer(1.0, Timer_GuestTick, _, TIMER_REPEAT);
}

void Guest_OnMapStart()
{
	Guest_Forget();
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	if (StrContains(map, "mvm_", false) != -1)
	{
		return; // the wave has its own robots
	}
	for (int class = 1; class < sizeof(s_sGuestModels); class++)
	{
		PrecacheModel(s_sGuestModels[class], true);
	}
}

static void Guest_Forget()
{
	for (int i = 0; i < GUEST_MAX; i++)
	{
		s_bGuestUsed[i] = false;
	}
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_iGuestReq[client] = 0;
		s_bGuestOut[client] = false;
	}
}

/** Map end and plugin end (Neutral_Shutdown, which puts friendly fire and the quota back). */
void Guest_Shutdown()
{
	Guest_SendAll("the map or the plugin ended");
	Guest_Forget();
}

/** `client` is a guest robot in play. */
bool Guest_IsOut(int client)
{
	return client >= 1 && client <= MaxClients && s_bGuestOut[client];
}

/** `client` is the bot of a guest: coming, out, or just killed (it stays a second). */
bool Guest_IsBot(int client)
{
	return client >= 1 && client <= MaxClients && s_iGuestReq[client] != 0;
}

/** A guest robot is in play. */
bool Guest_AnyOut()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_bGuestOut[client])
		{
			return true;
		}
	}
	return false;
}

/** Guests on this server: coming, out and leaving. */
int Guest_Count()
{
	int count = 0;
	for (int i = 0; i < GUEST_MAX; i++)
	{
		if (s_bGuestUsed[i])
		{
			count++;
		}
	}
	return count;
}

/* ------------------------------- coming ------------------------------- */

/** A guest could come now; false with the reason. */
bool Guest_CanStart(char[] reason, int maxlen)
{
	if (g_bRobotServer)
	{
		strcopy(reason, maxlen, "robot servers have their own robots");
		return false;
	}
	if (Legends_ActiveCount() + Neutral_ComingCount() > 0)
	{
		strcopy(reason, maxlen, "a Legend is out or coming here");
		return false;
	}
	if (!g_bAttrib)
	{
		strcopy(reason, maxlen, "tf2attributes is not loaded");
		return false;
	}
	return Neutral_MapAllows(reason, maxlen);
}

/** Bring a guest of this class; false with the reason when it cannot come now. */
static bool Guest_Start(int classType, int tag, char[] reason, int maxlen)
{
	if (!Guest_CanStart(reason, maxlen))
	{
		return false;
	}
	char cls[16];
	Legends_BotClassName(classType, cls, sizeof(cls));
	if (cls[0] == '\0' || classType >= sizeof(s_sGuestModels))
	{
		strcopy(reason, maxlen, "there is no such class");
		return false;
	}
	int req = -1;
	for (int i = 0; i < GUEST_MAX; i++)
	{
		if (!s_bGuestUsed[i])
		{
			req = i;
			break;
		}
	}
	if (req == -1)
	{
		strcopy(reason, maxlen, "every guest robot slot is taken");
		return false;
	}
	// The side of the guests that are out, else the team with fewer players.
	int out = Guest_First();
	int team = out != 0 ? GetClientTeam(out) : Neutral_FewerTeam();

	Neutral_HoldQuota();

	s_bGuestUsed[req] = true;
	s_bGuestAdding[req] = true;
	s_bGuestWaiting[req] = false;
	s_bGuestLeaving[req] = false;
	s_fGuestAddedAt[req] = GetEngineTime();
	s_iGuestClient[req] = 0;
	s_iGuestClass[req] = classType;
	s_iGuestTag[req] = tag;
	ServerCommand("tf_bot_add 1 %s %s expert %s%d", cls, team == 3 ? "blue" : "red", GUEST_BOT_NAME, req);
	return true;
}

/** Neutral_OnClientPutInServer: a guest's bot connected. */
void Guest_OnClientPutInServer(int client)
{
	s_iGuestReq[client] = 0;
	s_bGuestOut[client] = false;
	if (!IsFakeClient(client))
	{
		return;
	}
	char name[MAX_NAME_LENGTH], wanted[32];
	GetClientName(client, name, sizeof(name));
	if (StrContains(name, GUEST_BOT_NAME) == -1)
	{
		return;
	}
	for (int i = 0; i < GUEST_MAX; i++)
	{
		FormatEx(wanted, sizeof(wanted), "%s%d", GUEST_BOT_NAME, i);
		if (!s_bGuestUsed[i] || !s_bGuestAdding[i] || StrContains(name, wanted) == -1)
		{
			continue;
		}
		s_bGuestAdding[i] = false;
		s_bGuestWaiting[i] = true;
		s_iGuestClient[i] = client;
		s_iGuestReq[client] = i + 1;
		Neutral_PinQuota();
		return;
	}
	KickClient(client, "%s", "The robot left"); // it came too late: nobody waits for it now
}

public void Guest_OnPlayerSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int userid = event.GetInt("userid");
	int client = GetClientOfUserId(userid);
	if (!Guest_IsBot(client))
	{
		return;
	}
	int i = s_iGuestReq[client] - 1;
	if (s_bGuestWaiting[i])
	{
		CreateTimer(0.2, Timer_GuestReady, userid, TIMER_FLAG_NO_MAPCHANGE);
	}
	else if (s_bGuestOut[client])
	{
		Guest_Leave(i, "the round started again"); // a new life has none of what made it special
	}
}

public Action Timer_GuestReady(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (!Guest_IsBot(client))
	{
		return Plugin_Stop;
	}
	int i = s_iGuestReq[client] - 1;
	if (!s_bGuestWaiting[i] || s_bGuestLeaving[i] || !IsPlayerAlive(client))
	{
		return Plugin_Stop;
	}
	if (!g_bAttrib)
	{
		Guest_Leave(i, "tf2attributes is not loaded");
		return Plugin_Stop;
	}
	s_bGuestWaiting[i] = false;
	float spot[3];
	if (Neutral_FindSpot(client, spot))
	{
		TeleportEntity(client, spot, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
	}
	SetVariantString(s_sGuestModels[s_iGuestClass[i]]);
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
	// Nobody heals it and health packs do nothing, as with a neutral legend.
	TF2Attrib_SetByDefIndex(client, 69, 0.0);
	TF2Attrib_SetByDefIndex(client, 109, 0.0);
	Guest_StartMoving(i, client, !Guest_AnyOut());
	s_bGuestOut[client] = true;
	Neutral_ForceFriendlyFire();

	Call_StartForward(s_hGuestSpawned);
	Call_PushCell(client);
	Call_PushCell(s_iGuestTag[i]);
	Call_Finish();
	return Plugin_Stop;
}

/* ------------------------------- in play ------------------------------- */

/** The first guest in play, 0 when none. */
static int Guest_First()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_bGuestOut[client] && IsClientInGame(client))
		{
			return client;
		}
	}
	return 0;
}

public Action Timer_GuestTick(Handle timer)
{
	float now = GetEngineTime();
	for (int i = 0; i < GUEST_MAX; i++)
	{
		if (!s_bGuestUsed[i] || s_bGuestLeaving[i])
		{
			continue;
		}
		if (s_bGuestAdding[i] && now - s_fGuestAddedAt[i] > GUEST_ADD_TIMEOUT)
		{
			Guest_Leave(i, "its bot did not join (bot quota or slots?)");
		}
		else if (s_bGuestWaiting[i] && now - s_fGuestAddedAt[i] > GUEST_SPAWN_TIMEOUT)
		{
			Guest_Leave(i, "its bot joined but never spawned");
		}
	}
	int first = Guest_First();
	if (first == 0)
	{
		return Plugin_Continue;
	}
	Guest_PickSide(first, now);
	for (int i = 0; i < GUEST_MAX; i++)
	{
		if (s_bGuestUsed[i] && !s_bGuestLeaving[i] && Guest_IsOut(s_iGuestClient[i]) && IsPlayerAlive(s_iGuestClient[i]))
		{
			Guest_KeepMoving(i, s_iGuestClient[i]);
		}
	}
	return Plugin_Continue;
}

/* ------------------------------- leaving ------------------------------- */

/** Every guest leaves now: a legend is coming, the round ended, the map ends. */
void Guest_SendAll(const char[] why)
{
	for (int i = 0; i < GUEST_MAX; i++)
	{
		if (s_bGuestUsed[i])
		{
			Guest_Leave(i, why);
		}
	}
}

/** One guest leaves: its bot is kicked, or no longer waited for. */
static void Guest_Leave(int i, const char[] why)
{
	if (s_bGuestLeaving[i])
	{
		return;
	}
	s_bGuestLeaving[i] = true;
	int client = s_iGuestClient[i];
	bool here = Guest_IsBot(client) && s_iGuestReq[client] == i + 1 && IsClientInGame(client);
	char title[MAX_NAME_LENGTH];
	if (here)
	{
		GetClientName(client, title, sizeof(title));
	}
	else
	{
		FormatEx(title, sizeof(title), "%s%d", GUEST_BOT_NAME, i);
	}
	LogMessage("Special robot: %s left: %s", title, why);
	if (here)
	{
		Guest_NotOut(client);
		KickClient(client, "%s", "The robot left");
		return; // Guest_OnDisconnect frees the request and puts the quota back
	}
	s_bGuestUsed[i] = false;
	Neutral_RestoreQuotaIfDone();
}

/** The robot is out of play; friendly fire goes back with the last neutral one. */
static void Guest_NotOut(int client)
{
	if (!s_bGuestOut[client])
	{
		return;
	}
	s_bGuestOut[client] = false;
	if (!Neutral_IsActive())
	{
		Neutral_RestoreFriendlyFire();
	}
}

public void Guest_OnPlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	int userid = event.GetInt("userid");
	int client = GetClientOfUserId(userid);
	if (!Guest_IsOut(client) || (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER) != 0)
	{
		return;
	}
	s_bGuestLeaving[s_iGuestReq[client] - 1] = true;
	Guest_NotOut(client);
	// After the death event and what other plugins do with it have run.
	CreateTimer(1.0, Timer_GuestKick, userid, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_GuestKick(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (Guest_IsBot(client) && IsClientInGame(client))
	{
		KickClient(client, "%s", "The robot left");
	}
	return Plugin_Stop;
}

public void Guest_OnRoundWin(Event event, const char[] name, bool dontBroadcast)
{
	Guest_SendAll("the round ended");
}

void Guest_OnDisconnect(int client)
{
	if (!Guest_IsBot(client))
	{
		return;
	}
	int i = s_iGuestReq[client] - 1;
	s_iGuestReq[client] = 0;
	Guest_NotOut(client);
	s_bGuestUsed[i] = false;
	Neutral_RestoreQuotaIfDone();
	// Others are still in: the quota must not call a new bot for the one that left.
	RequestFrame(Guest_RepinQuota);
}

public void Guest_RepinQuota(any data)
{
	Neutral_RepinQuota();
}

/* ------------------------------- natives ------------------------------- */

public any Native_AddGuest(Handle plugin, int numParams)
{
	char reason[96];
	bool coming = Guest_Start(GetNativeCell(1), GetNativeCell(2), reason, sizeof(reason));
	SetNativeString(3, reason, GetNativeCell(4));
	return coming;
}

public any Native_RemoveGuest(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	if (!Guest_IsBot(client))
	{
		return false;
	}
	char why[96];
	GetNativeString(2, why, sizeof(why));
	Guest_Leave(s_iGuestReq[client] - 1, why);
	return true;
}

public any Native_GuestCount(Handle plugin, int numParams)
{
	return Guest_Count();
}

// titan-consumables: Giant Yourself (titantf/titan#1340). The user grows to
// twice their size for a minute, like "Titanic" in the Titan+ body size
// menu (sm_resize): the model, its hitboxes and the collision box grow
// together (TF2's SetModelScale input); health stays as it is. Refused (not
// spent) while dead, off RED/BLU, when already resized (body size, Beast
// Soul, a giant robot) and where there is no room to grow. The size goes back
// when the time is up, on death or respawn, on disconnect and on a plugin
// unload. Normal servers and MvM only (Slots_ModeAllows).
//
// Royal Titan and Mega Hulk (#286) are the same with a huge health pool: less
// speed, no healing and a tint (colossus.sp) for a shorter time. They wait for
// the server's answer (Giant_Waits), end with the round too, and each has a
// server wait longer than it lasts, so there is never more than one of a kind.
// playerboss.sp (#1229) uses the size helpers too.

#define GIANT_SOUND "items/powerup_pickup_strength.wav"

#define GIANT_YOURSELF 0
#define GIANT_ROYAL 1
#define GIANT_HULK 2
#define GIANT_KINDS 3

static const char s_sGiantFunction[GIANT_KINDS][] = { GIANT_FUNCTION, ROYALTITAN_FUNCTION, MEGAHULK_FUNCTION };
static const char s_sGiantName[GIANT_KINDS][] = { "Giant Yourself", "Royal Titan", "Mega Hulk" };
static const char s_sGiantHex[GIANT_KINDS][] = { "FF8C00", "FFC83C", "5AD23C" };
static const char s_sGiantNews[GIANT_KINDS][] = { "is twice the size", "is a giant with 10,000 health", "is a giant with 100,000 health" };
static const float s_flGiantScale[GIANT_KINDS] = { 2.0, 1.75, 2.25 };
static const float s_flGiantSeconds[GIANT_KINDS] = { 60.0, 45.0, 20.0 };
static const int s_iGiantBody[GIANT_KINDS] = { 0, 10000, 100000 }; // health, 0 = the player's own body
static const float s_flGiantSpeed[GIANT_KINDS] = { 1.0, 0.75, 0.5 };
static const int s_iGiantWait[GIANT_KINDS] = { 0, 120, 600 }; // seconds between two on one server
static const int s_iGiantColor[GIANT_KINDS][3] = { { 255, 255, 255 }, { 255, 200, 60 }, { 90, 210, 60 } };

static int s_iGiantUserId[MAXPLAYERS + 1]; // userid while this item made the player giant
static Handle s_hGiantTimer[MAXPLAYERS + 1];
static int s_iGiantKind[MAXPLAYERS + 1];
static int s_iGiantAt[GIANT_KINDS]; // GetTime() of the last one on this server (0 = never)

void Giant_Init()
{
	HookEvent("player_spawn", Giant_OnSpawnOrDeath);
	HookEvent("player_death", Giant_OnSpawnOrDeath);
	HookEvent("player_team", Giant_OnTeam);
	HookEvent("teamplay_round_win", Giant_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEventEx("teamplay_round_stalemate", Giant_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEventEx("arena_win_panel", Giant_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEvent("teamplay_round_start", Giant_OnRoundEdge, EventHookMode_PostNoCopy); // a restarted round
}

/** GIANT_YOURSELF, GIANT_ROYAL or GIANT_HULK for its function, else -1. */
int Giant_Kind(const char[] fn)
{
	for (int kind = 0; kind < GIANT_KINDS; kind++)
	{
		if (StrEqual(fn, s_sGiantFunction[kind]))
		{
			return kind;
		}
	}
	return -1;
}

/** Royal Titan and Mega Hulk wait for the server's answer (Results_WaitsForResult). */
bool Giant_Waits(const char[] fn)
{
	return Giant_Kind(fn) > GIANT_YOURSELF;
}

void Giant_Precache()
{
	PrecacheSound(GIANT_SOUND);
}

/** TF2's own SetModelScale input: the model, hitboxes and collision box grow together. */
void Giant_SetScale(int client, float scale)
{
	char value[16];
	FormatEx(value, sizeof(value), "%.2f 0", scale);
	SetVariantString(value);
	AcceptEntityInput(client, "SetModelScale");
	SetEntPropFloat(client, Prop_Send, "m_flModelScale", scale);
}

public bool Giant_TraceWorld(int entity, int contentsMask, any data)
{
	return entity == 0 || entity > MaxClients; // the map and props: players move out of the way
}

/** The player's hull at `scale` fits where they stand. */
bool Giant_Fits(int client, float scale)
{
	float pos[3], mins[3], maxs[3];
	GetClientAbsOrigin(client, pos);
	pos[2] += 2.0;
	mins[0] = -24.0 * scale;
	mins[1] = -24.0 * scale;
	maxs[0] = 24.0 * scale;
	maxs[1] = 24.0 * scale;
	maxs[2] = 82.0 * scale;
	TR_TraceHullFilter(pos, pos, mins, maxs, MASK_PLAYERSOLID, Giant_TraceWorld, client);
	return !TR_DidHit();
}

/** Already another size: body size, Beast Soul's giant form, a giant robot. */
bool Giant_Resized(int client)
{
	return GetEntPropFloat(client, Prop_Send, "m_flModelScale") != 1.0 || TF2_IsPlayerInCondition(client, TFCond_HalloweenGiant);
}

/** The player's own max health is as high as this kind's (x1000 servers): it would only slow them down. */
static bool Giant_NoGain(int client, int kind)
{
	return s_iGiantBody[kind] > 0 && Colossus_OwnMax(client) >= s_iGiantBody[kind];
}

/** Refusals before the consume: the item is not spent. */
bool Giant_CheckUsable(int client, int kind)
{
	int left = Spectacle_WaitLeft(s_iGiantAt[kind], s_iGiantWait[kind]);
	if (!IsPlayerAlive(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You must be alive to use this. The item was not consumed.");
	}
	else if (GetClientTeam(client) < 2)
	{
		Titan_PrintPlain(client, "\x07FF4040Join a team first. The item was not consumed.");
	}
	else if (s_iGiantUserId[client] != 0 || Giant_Resized(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You are already another size. The item was not consumed.");
	}
	else if (left > 0)
	{
		Cons_PrintCooldown(client, s_sGiantName[kind], left);
	}
	else if (Giant_NoGain(client, kind))
	{
		Titan_PrintPlain(client, "\x07FF4040Your own health is already as high as this gives. The item was not consumed.");
	}
	else if (!Giant_Fits(client, s_flGiantScale[kind]))
	{
		Titan_PrintPlain(client, "\x07FF4040There is no room to grow here. Move to an open space and try again. The item was not consumed.");
	}
	else
	{
		return true;
	}
	return false;
}

/** Applied consume: giant for this kind's time. False = refund. */
bool Giant_Apply(int client, int kind)
{
	if (!IsPlayerAlive(client) || GetClientTeam(client) < 2 || s_iGiantUserId[client] != 0 || Giant_Resized(client)
		|| Spectacle_WaitLeft(s_iGiantAt[kind], s_iGiantWait[kind]) > 0 || Giant_NoGain(client, kind)
		|| !Giant_Fits(client, s_flGiantScale[kind]))
	{
		return false;
	}
	Giant_SetScale(client, s_flGiantScale[kind]);
	s_iGiantUserId[client] = GetClientUserId(client);
	s_iGiantKind[client] = kind;
	s_iGiantAt[kind] = GetTime();
	if (s_iGiantBody[kind] > 0)
	{
		Colossus_On(client, s_iGiantBody[kind], s_flGiantSpeed[kind], s_iGiantColor[kind]);
	}
	delete s_hGiantTimer[client];
	s_hGiantTimer[client] = CreateTimer(s_flGiantSeconds[kind], Timer_GiantEnd, client, TIMER_FLAG_NO_MAPCHANGE);
	EmitSoundToAll(GIANT_SOUND, client);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used \x07%s%s\x01 and %s for %d seconds!", name, s_sGiantHex[kind], s_sGiantName[kind],
		s_sGiantNews[kind], RoundToFloor(s_flGiantSeconds[kind]));
	LogMessage("%s: %L grew to %.2fx for %.0f seconds", s_sGiantName[kind], client, s_flGiantScale[kind], s_flGiantSeconds[kind]);
	return true;
}

/** Back to normal size when this item made the player giant. */
static void Giant_End(int client, bool tell)
{
	if (s_iGiantUserId[client] == 0)
	{
		return;
	}
	bool same = IsClientInGame(client) && GetClientUserId(client) == s_iGiantUserId[client];
	s_iGiantUserId[client] = 0;
	delete s_hGiantTimer[client];
	int kind = s_iGiantKind[client];
	if (same)
	{
		Colossus_Off(client); // nothing for a Giant Yourself
	}
	if (!same || GetEntPropFloat(client, Prop_Send, "m_flModelScale") != s_flGiantScale[kind])
	{
		return; // gone, or something else set another size since
	}
	Giant_SetScale(client, 1.0);
	if (tell && IsPlayerAlive(client))
	{
		Titan_PrintPlain(client, "Your \x07%s%s\x01 wore off.", s_sGiantHex[kind], s_sGiantName[kind]);
		LogMessage("%s: %L is back to normal size", s_sGiantName[kind], client);
	}
}

public Action Timer_GiantEnd(Handle timer, int client)
{
	s_hGiantTimer[client] = null; // this timer ends now; Giant_End must not delete it
	Giant_End(client, true);
	return Plugin_Stop;
}

public void Giant_OnSpawnOrDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0 && !(StrEqual(name, "player_death") && (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER)))
	{
		Giant_End(client, false);
	}
}

public void Giant_OnTeam(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0 && !event.GetBool("disconnect"))
	{
		Giant_End(client, false);
	}
}

/** The round is over: the ones with a health pool end, a Giant Yourself keeps its minute. */
public void Giant_OnRoundEdge(Event event, const char[] name, bool dontBroadcast)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_iGiantUserId[client] != 0 && s_iGiantBody[s_iGiantKind[client]] > 0)
		{
			Giant_End(client, true);
		}
	}
}

void Giant_ResetClient(int client)
{
	s_iGiantUserId[client] = 0;
	Colossus_Forget(client);
	delete s_hGiantTimer[client];
}

/** Map end: TIMER_FLAG_NO_MAPCHANGE already closed the timers, and the new map spawns everyone at normal size. */
void Giant_OnMapEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		s_iGiantUserId[client] = 0;
		s_hGiantTimer[client] = null;
		Colossus_Forget(client);
	}
}

/** Plugin unload: everyone this item made giant goes back to normal size. */
void Giant_RemoveAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		Giant_End(client, false);
	}
}

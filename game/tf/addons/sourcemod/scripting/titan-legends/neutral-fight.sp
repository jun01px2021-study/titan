// titan-legends: how the neutral legend of a normal server fights (#862):
// who may hurt whom while it is out (friendly fire on for the legend only),
// what it may not touch, and each power tick its side and its moves.
// neutral.sp brings it, times it and takes it away. It is on no team's side of
// the scoreboard (neutral-board.sp, #1745).

#include "neutral-board.sp"

#define NEUTRAL_SIDE_MIN_GAP    4.0
#define NEUTRAL_SIDE_MAX        20.0
#define NEUTRAL_SIGHT_RANGE     3000.0
#define NEUTRAL_STILL_UNITS     48.0
#define NEUTRAL_STILL_TICKS     20
#define NEUTRAL_CAMP_UNITS      768.0
#define NEUTRAL_CAMP_TICKS      10
#define NEUTRAL_SPOT_PICKS      8      // spot finder picks tried for a giant
#define NEUTRAL_OBJECTIVE_CLEAR 160.0  // around an objective, not on it

/** Spots tried around an objective (x, y), nearest first. */
static const float s_fNeutralOffsets[][] =
{
	{ 192.0, 0.0 }, { -192.0, 0.0 }, { 0.0, 192.0 }, { 0.0, -192.0 },
	{ 320.0, 320.0 }, { -320.0, 320.0 }, { 320.0, -320.0 }, { -320.0, -320.0 }
};

/** Entities a neutral legend may not touch: captures, the intelligence, resupply (a robot server's legend: all but resupply, mvm-boss.sp #1294). */
static const char s_sNeutralBlocked[][] =
{
	"trigger_capture_area", "func_capturezone", "item_teamflag", "func_regenerate"
};

/* Friendly fire was off and the legend turned it on. */
static bool s_bNeutralFF;

/* Side and camping of each legend (its slot), per power tick. */
static bool s_bNeutralSwitching;
static float s_fNeutralSideAt[MAX_LEGENDS_ACTIVE];
static float s_fNeutralStillPos[MAX_LEGENDS_ACTIVE][3];
static int s_iNeutralStillTicks[MAX_LEGENDS_ACTIVE];
static int s_iNeutralCampTicks[MAX_LEGENDS_ACTIVE];

/** Neutral_OnPromoted: side and camping counters of the legend start fresh. */
void Neutral_ResetMoves(int client)
{
	int slot = Legends_SlotOf(client);
	if (slot == -1)
	{
		return;
	}
	s_fNeutralSideAt[slot] = GetEngineTime();
	GetClientAbsOrigin(client, s_fNeutralStillPos[slot]);
	s_iNeutralStillTicks[slot] = 0;
	s_iNeutralCampTicks[slot] = 0;
}

/* --------------------------- who hurts whom ---------------------------- */

void Neutral_OnEntityCreated(int entity, const char[] classname)
{
	if (StrContains(classname, "obj_") == 0)
	{
		SDKHook(entity, SDKHook_OnTakeDamage, Neutral_OnTakeDamage);
		return;
	}
	for (int i = 0; i < sizeof(s_sNeutralBlocked); i++)
	{
		if (StrEqual(classname, s_sNeutralBlocked[i]))
		{
			SDKHook(entity, SDKHook_StartTouch, Neutral_OnBlockedTouch);
			SDKHook(entity, SDKHook_Touch, Neutral_OnBlockedTouch);
			return;
		}
	}
}

public Action Neutral_OnBlockedTouch(int entity, int other)
{
	if (other >= 1 && other <= MaxClients && (Neutral_IsNeutral(other) || MvmBoss_Blocks(entity, other)))
	{
		return Plugin_Handled;
	}
	return Plugin_Continue;
}

/**
 * Friendly fire is on only for the legends: a hit between two players or
 * buildings of one team that does not involve a legend is blocked; between
 * two legends of one side too (#1080: legends on different sides may fight).
 * The guest robots (guest.sp, #1589) count like legends, and never hurt each other.
 */
public Action Neutral_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	if (!s_bNeutralFF && NeutralPlayer_Client() == 0)
	{
		return Plugin_Continue;
	}
	// A hit "by the world" through an owned entity (titan-consumables' nuke spares
	// the launcher's team only while friendly fire is off) counts as its owner's.
	int by = attacker;
	if ((by < 1 || by > MaxClients) && inflictor > MaxClients && IsValidEntity(inflictor)
		&& HasEntProp(inflictor, Prop_Send, "m_hOwnerEntity"))
	{
		by = GetEntPropEnt(inflictor, Prop_Send, "m_hOwnerEntity");
	}
	if (by < 1 || by > MaxClients || !IsClientInGame(by))
	{
		return Plugin_Continue;
	}
	if (NeutralPlayer_Blocks(victim, by, inflictor, damage))
	{
		damage = 0.0;
		return Plugin_Handled;
	}
	if (!s_bNeutralFF)
	{
		return Plugin_Continue; // friendly fire is the server's own setting
	}
	bool legend = Neutral_IsSpecial(by) != Neutral_IsSpecial(victim);
	int victimTeam = GetEntProp(victim, Prop_Send, "m_iTeamNum");
	if ((by != victim && Guest_IsOut(by) && Guest_IsOut(victim))
		|| Legends_NeutralBlocks(GetClientTeam(by), victimTeam, legend, by == victim))
	{
		damage = 0.0;
		return Plugin_Handled;
	}
	return Plugin_Continue;
}

/** A legend, a guest robot or a player boss (neutral-player.sp): both teams may hurt it and it hurts both. */
static bool Neutral_IsSpecial(int entity)
{
	return Legends_IsLegend(entity) || Guest_IsOut(entity) || NeutralPlayer_Is(entity);
}

/** Friendly fire on, without the chat notice, unless it already was. */
void Neutral_ForceFriendlyFire()
{
	ConVar ff = FindConVar("mp_friendlyfire");
	if (ff == null || ff.BoolValue || s_bNeutralFF)
	{
		return;
	}
	s_bNeutralFF = true;
	Neutral_SetQuietly(ff, true);
}

void Neutral_RestoreFriendlyFire()
{
	if (!s_bNeutralFF)
	{
		return;
	}
	s_bNeutralFF = false;
	ConVar ff = FindConVar("mp_friendlyfire");
	if (ff != null)
	{
		Neutral_SetQuietly(ff, false);
	}
}

static void Neutral_SetQuietly(ConVar cv, bool value)
{
	int flags = cv.Flags;
	cv.Flags = flags & ~FCVAR_NOTIFY;
	cv.BoolValue = value;
	cv.Flags = flags;
}

/* ------------------------- its side and its moves ------------------------- */

/** The legend's side, and its sentries with it. */
static void Neutral_SetSide(int client, int slot, int team)
{
	if (team < 2 || GetClientTeam(client) == team || !IsPlayerAlive(client))
	{
		return;
	}
	Neutral_SwitchTeam(client, team);
	Powers_SetSentryTeam(slot, team);
	s_fNeutralSideAt[slot] = GetEngineTime();
}

/**
 * Moves a living neutral bot to the other side: a real team change (#1079).
 * Writing m_iTeamNum alone left the bot in its old team's player list; when it
 * left the server the engine removed it from the other team, so the old team
 * kept a dead entry until the map changed and every game client on that team
 * crashed. ChangeClientTeam moves it between the team lists. The life state
 * is "dead" for that moment only, so TF2 does not kill it for switching (the
 * same way boss-mode plugins move a live boss), and the switch is silent.
 */
void Neutral_SwitchTeam(int client, int team)
{
	s_bNeutralSwitching = true;
	int life = GetEntProp(client, Prop_Send, "m_lifeState");
	SetEntProp(client, Prop_Send, "m_lifeState", 2);
	ChangeClientTeam(client, team);
	SetEntProp(client, Prop_Send, "m_lifeState", life);
	s_bNeutralSwitching = false;
}

/** The side switches of every neutral legend out stay out of chat and the kill feed. */
public Action Neutral_OnPlayerTeamPre(Event event, const char[] name, bool dontBroadcast)
{
	int userid = event.GetInt("userid");
	int slot = Legends_SlotOfUserId(userid);
	if (s_bNeutralSwitching || (slot != -1 && g_bBossNeutral[slot]) || Guest_IsBot(GetClientOfUserId(userid)))
	{
		event.BroadcastDisabled = true;
		event.SetBool("silent", true);
	}
	return Plugin_Continue;
}

/** Each power tick: pick the side to fight, and never stand still or camp a spawn. */
void Neutral_Tick(int client)
{
	int slot = Legends_SlotOf(client);
	if (slot == -1 || !g_bBossNeutral[slot])
	{
		return;
	}
	int team = GetClientTeam(client);
	int side = Legends_NeutralSide(team, Neutral_NearestTeamSeen(client), GetEngineTime() - s_fNeutralSideAt[slot],
		NEUTRAL_SIDE_MIN_GAP, NEUTRAL_SIDE_MAX);
	if (side != team)
	{
		Neutral_SetSide(client, slot, side);
	}

	float pos[3];
	GetClientAbsOrigin(client, pos);
	if (GetVectorDistance(pos, s_fNeutralStillPos[slot]) > NEUTRAL_STILL_UNITS)
	{
		s_fNeutralStillPos[slot] = pos;
		s_iNeutralStillTicks[slot] = 0;
	}
	else
	{
		s_iNeutralStillTicks[slot]++;
	}
	s_iNeutralCampTicks[slot] = Neutral_NearSpawn(pos) ? s_iNeutralCampTicks[slot] + 1 : 0;
	if (s_iNeutralStillTicks[slot] >= NEUTRAL_STILL_TICKS || s_iNeutralCampTicks[slot] >= NEUTRAL_CAMP_TICKS)
	{
		s_iNeutralStillTicks[slot] = 0;
		s_iNeutralCampTicks[slot] = 0;
		float spot[3];
		if (Neutral_FindSpot(client, spot))
		{
			TeleportEntity(client, spot, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
			s_fNeutralStillPos[slot] = spot;
		}
	}
}

public bool Neutral_TraceWorld(int entity, int contentsMask, any data)
{
	return entity == 0 || entity > MaxClients;
}

public bool Neutral_TraceNotSelf(int entity, int contentsMask, any data)
{
	return entity != data;
}

/** Team of the nearest living player in a team the bot can see (not a legend or a guest robot), 0 when none. */
int Neutral_NearestTeamSeen(int client)
{
	float eyes[3], target[3];
	GetClientEyePosition(client, eyes);
	int bestTeam = 0;
	float best = NEUTRAL_SIGHT_RANGE;
	for (int other = 1; other <= MaxClients; other++)
	{
		if (other == client || !IsClientInGame(other) || !IsPlayerAlive(other) || Neutral_IsSpecial(other))
		{
			continue;
		}
		int team = GetClientTeam(other);
		if (team < 2)
		{
			continue;
		}
		GetClientEyePosition(other, target);
		float distance = GetVectorDistance(eyes, target);
		if (distance >= best)
		{
			continue;
		}
		TR_TraceRayFilter(eyes, target, MASK_VISIBLE, RayType_EndPoint, Neutral_TraceWorld, client);
		if (TR_DidHit())
		{
			continue;
		}
		best = distance;
		bestTeam = team;
	}
	return bestTeam;
}

bool Neutral_NearSpawn(const float pos[3])
{
	float spawn[3];
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "info_player_teamspawn")) != -1)
	{
		GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", spawn);
		if (GetVectorDistance(pos, spawn) < NEUTRAL_CAMP_UNITS)
		{
			return true;
		}
	}
	return false;
}

/**
 * A place for the legend with room for a giant and away from the spawns, from
 * the shared spot finder (titan/spots, #948): first a spot around a random
 * objective (control point, flag, cart) so it comes where the fight is, then
 * any spot the finder picks (nav mesh, near a player, near a pack). Every one
 * gets the finder's checks (ground, water, spawn rooms, hurt triggers, players,
 * fair to both teams), a giant's hull and the nav check of TitanSpots_PointOk
 * (#1265: no spawn-room nav, reachable), with one log line per search.
 */
bool Neutral_FindSpot(int client, float out[3])
{
	TitanSpotOptions opt;
	opt.Init();
	opt.objectiveClear = NEUTRAL_OBJECTIVE_CLEAR;
	opt.remember = false;
	TitanSpots_ClearRejects();
	if (Neutral_ObjectiveSpot(client, opt, out))
	{
		Neutral_LogSpot(1, 1);
		return true;
	}
	opt.Init();
	opt.count = NEUTRAL_SPOT_PICKS;
	opt.minSpacing = 128.0;
	opt.remember = false;
	float spots[NEUTRAL_SPOT_PICKS][3];
	TitanSpotSource sources[NEUTRAL_SPOT_PICKS];
	int found = TitanSpots_Find(spots, sources, opt);
	for (int i = 0; i < found; i++)
	{
		if (Neutral_SpotOk(client, spots[i], out))
		{
			Neutral_LogSpot(1, found);
			return true;
		}
	}
	Neutral_LogSpot(0, found);
	return false;
}

/** A giant fits at the finder's floor point and the place passes TitanSpots_PointOk (spawn rooms and unreachable nav, #1265). */
static bool Neutral_SpotOk(int client, const float spot[3], float out[3])
{
	char why[64];
	return Neutral_GiantFits(client, spot, out) && TitanSpots_PointOk(out, "legend-teleport", why, sizeof(why), false);
}

/** One log line per legend teleport search: how many spots were left and why the others were turned down (#1265). */
static void Neutral_LogSpot(int picked, int found)
{
	TitanSpotSource none[1];
	char line[256];
	TitanSpots_Summary("legend-teleport", picked, found, none, line, sizeof(line));
	LogMessage("%s", line);
}

/** A spot around a random objective that passes the finder's checks and fits a giant. */
static bool Neutral_ObjectiveSpot(int client, const TitanSpotOptions opt, float out[3])
{
	int candidates[64];
	int count = Neutral_AddCandidates("team_control_point", candidates, 0);
	count = Neutral_AddCandidates("item_teamflag", candidates, count);
	count = Neutral_AddCandidates("mapobj_cart_dispenser", candidates, count);
	if (count == 0)
	{
		return false;
	}
	TitanSpots_ReadMap();
	float none[1][3], at[3], ground[3], spot[3];
	int first = GetURandomInt() % count;
	for (int n = 0; n < count; n++)
	{
		float base[3];
		GetEntPropVector(candidates[(first + n) % count], Prop_Data, "m_vecAbsOrigin", base);
		for (int k = 0; k < sizeof(s_fNeutralOffsets); k++)
		{
			at[0] = base[0] + s_fNeutralOffsets[k][0];
			at[1] = base[1] + s_fNeutralOffsets[k][1];
			at[2] = base[2];
			if (Neutral_Floor(client, at, ground) && TitanSpots_Check(ground, opt, none, 0, spot) && Neutral_SpotOk(client, spot, out))
			{
				return true;
			}
		}
	}
	return false;
}

static int Neutral_AddCandidates(const char[] classname, int[] candidates, int count)
{
	int entity = -1;
	while (count < 64 && (entity = FindEntityByClassname(entity, classname)) != -1)
	{
		candidates[count++] = entity;
	}
	return count;
}

/** The floor under an objective offset (an objective's origin may float above it). */
static bool Neutral_Floor(int client, const float at[3], float ground[3])
{
	float start[3], end[3];
	start[0] = at[0];
	start[1] = at[1];
	start[2] = at[2] + 64.0;
	end[0] = at[0];
	end[1] = at[1];
	end[2] = at[2] - 512.0;
	TR_TraceRayFilter(start, end, MASK_PLAYERSOLID, RayType_EndPoint, Neutral_TraceWorld, client);
	if (!TR_DidHit() || TR_StartSolid())
	{
		return false;
	}
	TR_GetEndPosition(ground);
	return true;
}

/** A giant's hull fits a step above the floor point `spot`, out of the spawn camp radius; `out` is where it goes. */
static bool Neutral_GiantFits(int client, const float spot[3], float out[3])
{
	float ground[3];
	ground = spot;
	ground[2] += 8.0;
	float mins[3], maxs[3];
	mins[0] = -24.0 * LEGENDS_GIANT_SCALE;
	mins[1] = -24.0 * LEGENDS_GIANT_SCALE;
	maxs[0] = 24.0 * LEGENDS_GIANT_SCALE;
	maxs[1] = 24.0 * LEGENDS_GIANT_SCALE;
	maxs[2] = 82.0 * LEGENDS_GIANT_SCALE;
	TR_TraceHullFilter(ground, ground, mins, maxs, MASK_PLAYERSOLID, Neutral_TraceNotSelf, client);
	if (TR_DidHit() || Neutral_NearSpawn(ground))
	{
		return false;
	}
	out[0] = ground[0];
	out[1] = ground[1];
	out[2] = ground[2];
	return true;
}

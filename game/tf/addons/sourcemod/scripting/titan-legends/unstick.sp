// titan-legends: a robot server's legend stays where robots walk and players
// can hurt it (#1272). Live MvM showed a Legend on a ledge of the robots' spawn
// behind a fence: it could not walk off, and TF2 keeps the robots' spawn room
// shield (TFCond_UberchargedHidden) on a robot while it is in its spawn room,
// so no hit counted and the wave could not end.
// - Promoted (Spawn_Promote): where it stands goes through the shared spot
//   finder's robot path check (include/titan/spots/path.inc). In its spawn
//   room or on the path it stays; anywhere else (a roof, a ledge, off the nav)
//   it moves to the nearest robot path spot.
// - Each power tick: a legend that has not moved UNSTICK_STILL_UNITS for
//   UNSTICK_STILL_TICKS seconds while off the path, still shielded, with no
//   human in sight, or that its own bot logic reports stuck, or that is still
//   in a spawn room after UNSTICK_ROOM_TICKS seconds, moves to the nearest
//   robot path spot (none: back to its robot spawn). One log line each:
//   "Legends: moved Legend <n> <name> (slot <s>) from <x y z> to <x y z>: <reason> (#1272)".
// - Out of every spawn room, or once moved, the spawn shield and any no-damage
//   state are taken off: a legend in play can always be hurt.
// On a normal server the neutral legend has its own camp rule (neutral-fight.sp).

#define UNSTICK_STILL_UNITS 32.0
#define UNSTICK_STILL_TICKS 8   // power ticks (seconds) standing still before it counts as stuck
#define UNSTICK_ROOM_TICKS  25  // seconds in a spawn room before it is moved out
#define UNSTICK_BOT_SECONDS 5.0 // the bot's own stuck time that counts on its own
#define UNSTICK_SEE_RANGE   2500.0
#define UNSTICK_NEAR_UNITS  64.0 // a spot this close is where it stands already

static float s_fUnPos[MAX_LEGENDS_ACTIVE][3];
static int s_iUnStill[MAX_LEGENDS_ACTIVE];
static int s_iUnRoom[MAX_LEGENDS_ACTIVE];
static int s_iUnUnseen[MAX_LEGENDS_ACTIVE];
static int s_iUnShield[MAX_LEGENDS_ACTIVE];
static float s_fUnSpawn[MAX_LEGENDS_ACTIVE][3];
static bool s_bUnSpawn[MAX_LEGENDS_ACTIVE];

void Unstick_OnMapStart()
{
	// The nav mesh and the map's entities are in by then (#1265 proof line).
	CreateTimer(10.0, Timer_SpotsSelfCheck, _, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_SpotsSelfCheck(Handle timer)
{
	TitanSpots_SelfCheck();
	return Plugin_Stop;
}

static bool Unstick_Applies(int slot)
{
	return slot != -1 && g_bRobotServer && !g_bBossNeutral[slot];
}

/** Spawn_Promote: check where the new legend stands, move it to the robot path when robots cannot walk from there. */
void Unstick_Promoted(int client, int slot)
{
	if (!Unstick_Applies(slot))
	{
		return;
	}
	float pos[3];
	GetClientAbsOrigin(client, pos);
	s_fUnPos[slot] = pos;
	s_iUnStill[slot] = 0;
	s_iUnRoom[slot] = 0;
	s_iUnUnseen[slot] = 0;
	s_iUnShield[slot] = 0;
	s_bUnSpawn[slot] = false;
	TitanSpots_ReadMap();
	char verdict[16];
	TitanSpots_PathAt(pos, verdict, sizeof(verdict));
	bool inRoom = StrEqual(verdict, "room") || TitanSpots_InTrigger(pos, TITAN_SPOTS_ROOMS, 0.0);
	if (inRoom)
	{
		s_fUnSpawn[slot] = pos; // its robot spawn, to go back to when no path spot is found
		s_bUnSpawn[slot] = true;
	}
	LogMessage("Legends: Legend %s %s (slot %d) spawn at %.0f %.0f %.0f: walkable check %s (#1272)",
		g_Boss[slot].numeral, g_Boss[slot].name, slot, pos[0], pos[1], pos[2], inRoom ? "room" : verdict);
	if (!inRoom && (StrEqual(verdict, "off") || StrEqual(verdict, "offpath")))
	{
		char reason[48];
		FormatEx(reason, sizeof(reason), "spawn point %s", verdict);
		Unstick_Move(client, slot, pos, reason);
	}
}

/** Each power tick (powers.sp): the still, room and shield counts, and a move when the legend is stuck. */
void Unstick_Tick(int client)
{
	int slot = Legends_SlotOf(client);
	if (!Unstick_Applies(slot))
	{
		return;
	}
	if (g_iBossTicks[slot] % 10 == 1)
	{
		TitanSpots_ReadMap(); // the spawn rooms and hurt triggers (doors may come and go)
	}
	float pos[3];
	GetClientAbsOrigin(client, pos);
	if (GetVectorDistance(pos, s_fUnPos[slot]) > UNSTICK_STILL_UNITS)
	{
		s_fUnPos[slot] = pos;
		s_iUnStill[slot] = 0;
	}
	else
	{
		s_iUnStill[slot]++;
	}
	bool inRoom = TitanSpots_InTrigger(pos, TITAN_SPOTS_ROOMS, 0.0);
	s_iUnRoom[slot] = inRoom ? s_iUnRoom[slot] + 1 : 0;
	s_iUnUnseen[slot] = Unstick_SeesHuman(client) ? 0 : s_iUnUnseen[slot] + 1;
	bool shielded = Unstick_Shielded(client);
	if (!inRoom && shielded)
	{
		// Out of its spawn room the shield must go (TF2 takes it off within a second on its own).
		if (++s_iUnShield[slot] >= 2)
		{
			Unstick_Unshield(client);
			LogMessage("Legends: Legend %s %s (slot %d) lost its spawn shield at %.0f %.0f %.0f out of spawn (#1272)",
				g_Boss[slot].numeral, g_Boss[slot].name, slot, pos[0], pos[1], pos[2]);
			s_iUnShield[slot] = 0;
		}
	}
	else
	{
		s_iUnShield[slot] = 0;
	}

	char reason[64];
	if (!Unstick_Reason(client, slot, pos, inRoom, shielded, reason, sizeof(reason)))
	{
		return;
	}
	s_iUnStill[slot] = 0;
	s_iUnRoom[slot] = 0;
	s_iUnUnseen[slot] = 0;
	Unstick_Move(client, slot, pos, reason);
}

/** Why the legend counts as stuck now, false when it does not. */
static bool Unstick_Reason(int client, int slot, const float pos[3], bool inRoom, bool shielded, char[] reason, int maxlen)
{
	if (s_iUnRoom[slot] >= UNSTICK_ROOM_TICKS)
	{
		FormatEx(reason, maxlen, "in a spawn room %ds", s_iUnRoom[slot]);
		return true;
	}
	float botStuck = 0.0;
	bool bot = s_iUnStill[slot] >= UNSTICK_STILL_TICKS / 2 && TitanSpots_BotStuck(client, botStuck) && botStuck >= UNSTICK_BOT_SECONDS;
	if (s_iUnStill[slot] < UNSTICK_STILL_TICKS)
	{
		if (bot)
		{
			FormatEx(reason, maxlen, "no path (bot stuck %.0fs)", botStuck);
		}
		return bot;
	}
	char verdict[16];
	TitanSpots_PathAt(pos, verdict, sizeof(verdict));
	if (StrEqual(verdict, "nonav"))
	{
		return false; // no nav mesh: nowhere to move it to, the shield rule above still holds
	}
	if (!inRoom && !StrEqual(verdict, "ok") && !StrEqual(verdict, "room"))
	{
		FormatEx(reason, maxlen, "still %ds, %s", s_iUnStill[slot], verdict);
		return true;
	}
	if (shielded || inRoom)
	{
		FormatEx(reason, maxlen, "still %ds, %s", s_iUnStill[slot], inRoom ? "in a spawn room" : "shielded");
		return true;
	}
	if (bot)
	{
		FormatEx(reason, maxlen, "still %ds, no path (bot stuck %.0fs)", s_iUnStill[slot], botStuck);
		return true;
	}
	// A Heavy that stands and fires is not stuck; an Engineer at its nest or a Medic with its patient waits.
	TFClassType cls = TF2_GetPlayerClass(client);
	if (s_iUnUnseen[slot] >= UNSTICK_STILL_TICKS && cls != TFClass_Engineer && cls != TFClass_Medic)
	{
		FormatEx(reason, maxlen, "still %ds, no human in sight", s_iUnStill[slot]);
		return true;
	}
	return false;
}

/** The robots' spawn room shield or another no-damage state (not a Medic's or a canteen's ÜberCharge, those end on their own). */
static bool Unstick_Shielded(int client)
{
	return TF2_IsPlayerInCondition(client, TFCond_UberchargedHidden) || GetEntProp(client, Prop_Data, "m_takedamage") != 2;
}

/** Hits count again: the spawn shield goes and the robot takes damage (DAMAGE_YES). */
static void Unstick_Unshield(int client)
{
	TF2_RemoveCondition(client, TFCond_UberchargedHidden);
	if (GetEntProp(client, Prop_Data, "m_takedamage") != 2)
	{
		SetEntProp(client, Prop_Data, "m_takedamage", 2, 1);
	}
}

/** A human of another side the legend can see within UNSTICK_SEE_RANGE (it is fighting, not stuck). */
static bool Unstick_SeesHuman(int client)
{
	float eye[3], other[3];
	GetClientEyePosition(client, eye);
	int team = GetClientTeam(client);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i == client || !IsClientInGame(i) || IsFakeClient(i) || !IsPlayerAlive(i) || GetClientTeam(i) == team || GetClientTeam(i) < 2)
		{
			continue;
		}
		GetClientEyePosition(i, other);
		if (GetVectorDistance(eye, other) > UNSTICK_SEE_RANGE)
		{
			continue;
		}
		TR_TraceRayFilter(eye, other, MASK_SOLID_BRUSHONLY, RayType_EndPoint, Spawn_TraceWorld, client);
		if (!TR_DidHit())
		{
			return true;
		}
	}
	return false;
}

/**
 * The legend goes to the nearest robot path spot its hull fits (not within
 * UNSTICK_NEAR_UNITS of where it stands, never in a spawn room or a hurt
 * trigger), else back to its robot spawn; then its shield goes. One log line.
 */
static void Unstick_Move(int client, int slot, const float from[3], const char[] reason)
{
	float to[3];
	char where[24] = "robot path";
	if (!Unstick_FindPathSpot(client, from, to))
	{
		if (!Unstick_RobotSpawn(client, slot, from, to))
		{
			LogMessage("Legends: Legend %s %s (slot %d) stuck at %.0f %.0f %.0f: %s, no robot path spot or robot spawn to move it to (#1272)",
				g_Boss[slot].numeral, g_Boss[slot].name, slot, from[0], from[1], from[2], reason);
			Unstick_Unshield(client);
			return;
		}
		strcopy(where, sizeof(where), "robot spawn");
	}
	TeleportEntity(client, to, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
	s_fUnPos[slot] = to;
	if (!TitanSpots_InTrigger(to, TITAN_SPOTS_ROOMS, 0.0))
	{
		Unstick_Unshield(client);
	}
	Titan_CreateParticleAt("teleported_mvm_bot", to, 2.0);
	LogMessage("Legends: moved Legend %s %s (slot %d) from %.0f %.0f %.0f to %.0f %.0f %.0f (%s): %s (#1272)",
		g_Boss[slot].numeral, g_Boss[slot].name, slot, from[0], from[1], from[2], to[0], to[1], to[2], where, reason);
}

/** The nearest path area centre (within 1024, then 4096, then 16384 units) where the legend's hull fits. */
static bool Unstick_FindPathSpot(int client, const float from[3], float to[3])
{
	static const float radii[] = { 1024.0, 4096.0, 16384.0 };
	float spots[TITAN_SPOTS_PATH_MAX][3], ground[3];
	char why[64];
	for (int r = 0; r < sizeof(radii); r++)
	{
		int n = TitanSpots_PathNear(from, radii[r], spots, TITAN_SPOTS_PATH_MAX);
		for (int i = 0; i < n; i++)
		{
			if (GetVectorDistance(spots[i], from) < UNSTICK_NEAR_UNITS || !TitanSpots_Ground(spots[i], ground))
			{
				continue;
			}
			if (Unstick_HullFits(client, ground) && TitanSpots_PointOk(ground, "legend-unstick", why, sizeof(why), false))
			{
				to = ground;
				to[2] += 8.0;
				return true;
			}
		}
		if (n == TITAN_SPOTS_PATH_MAX)
		{
			return false; // there were path areas near; none fit (a wider search finds the same ones first)
		}
	}
	return false;
}

/** The legend's own hull (its size now) fits a step above `ground`, players aside. */
static bool Unstick_HullFits(int client, const float ground[3])
{
	float start[3], mins[3], maxs[3];
	GetClientMins(client, mins);
	GetClientMaxs(client, maxs);
	start = ground;
	start[2] += 8.0;
	TR_TraceHullFilter(start, start, mins, maxs, MASK_PLAYERSOLID, Spawn_TraceWorld, client);
	return !TR_DidHit();
}

/** Where the legend spawned (when that was its spawn room), else the nearest enabled spawn point of the robots' side. */
static bool Unstick_RobotSpawn(int client, int slot, const float from[3], float to[3])
{
	if (s_bUnSpawn[slot] && GetVectorDistance(s_fUnSpawn[slot], from) >= UNSTICK_NEAR_UNITS)
	{
		to = s_fUnSpawn[slot];
		return true;
	}
	int team = GetClientTeam(client);
	float best = -1.0, at[3];
	int ent = -1;
	while ((ent = FindEntityByClassname(ent, "info_player_teamspawn")) != -1)
	{
		if (GetEntProp(ent, Prop_Send, "m_iTeamNum") != team || TitanSpots_IsDisabled(ent))
		{
			continue;
		}
		GetEntPropVector(ent, Prop_Data, "m_vecAbsOrigin", at);
		float dist = GetVectorDistance(at, from);
		if (dist >= UNSTICK_NEAR_UNITS && (best < 0.0 || dist < best))
		{
			best = dist;
			to = at;
		}
	}
	return best >= 0.0;
}

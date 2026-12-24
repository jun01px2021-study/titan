// titan-legends: a neutral robot hunts players (#1960). A neutral legend (neutral.sp) and a guest robot (guest.sp)
// belong to no team and can take no objective, yet TF2's own bot brain walks every bot to the point, the cart or the
// flag. So here the plugin picks whom the robot hunts and where it goes, and the brain keeps aiming and shooting.
//
// - Whom: who hurt it in the last seconds, else the nearest player of either team, one in sight before one behind a
//   wall. Not hunted: other neutral ones, cloaked players and ghosts, players in or by a spawn. The team hunted less
//   so far counts as nearer, so both teams get their share.
// - It keeps its target until that one is dead, safe in a spawn or unseen for HUNT_LOST seconds.
// - Its side follows the target (neutral-fight.sp). The guests share one side: the first one with a target leads, the
//   others hunt players of the same team.
// - Nobody to hunt: it walks to random places of the map, away from objectives.
// - The way: titan/botwalk, one path search a tick for all robots together. On a map without a nav mesh and on robot
//   servers nothing changes: the bot keeps TF2's brain there (mvm-boss.sp has its own rules).
// - The log has a line for each new target and one when the robot is done.

#define HUNT_THINK       0.5
#define HUNT_ATTACKED    8.0     // who hurt it this lately is hunted first
#define HUNT_HOLD        4.0     // a target in sight is kept at least this long
#define HUNT_UNSEEN      3.0     // a target out of sight this long gives way to one in sight
#define HUNT_LOST        20.0    // and is dropped after this
#define HUNT_SHUN        15.0    // a dropped target is left alone this long
#define HUNT_FAIR        20.0    // seconds a team may be hunted longer than the other
#define HUNT_NEAREST     4       // so many of the nearest players are checked for sight
#define HUNT_MAP_SECONDS 10.0    // spawn rooms and objectives are read again
#define HUNT_BY_OBJECTIVE 256.0  // for the log: this near an objective

enum struct Hunt
{
	bool on;
	float since;
	float thinkAt;
	int target;         // userid, 0 = nobody
	float pickedAt;
	float seenAt;
	bool visible;
	int attacker;       // userid
	float attackedAt;
	int shunned;        // userid
	float shunUntil;
	bool roaming;
	float roam[3];
	float roamAt;       // no new place before this
	float last[3];      // where it was at the last thought
	int targets[2];     // for the log, RED and BLU
	float seconds[2];
	int damage[2];
	float idle;
	float byObjective;
}

static ConVar s_cvHunt;
static Hunt s_Hunt[MAXPLAYERS + 1];
static int s_iHunts;                          // robots hunting now
static float s_fHuntMapAt;
static bool s_bHuntSafe[MAXPLAYERS + 1];      // the player is in or by a spawn
static float s_fHuntSafeAt[MAXPLAYERS + 1];

void Hunt_Init()
{
	BotWalk_Init();
	s_cvHunt = CreateConVar("titan_legends_hunt", "0", "Neutral legends and special robots of a normal server hunt players (#1960): 1 on, 0 off (TF2's own bot brain walks them, to objectives too)", _, true, 0.0, true, 1.0);
	HookEvent("player_hurt", Hunt_OnPlayerHurt);
	LogMessage("neutral robots can hunt players and leave the objective alone (#1960, titan_legends_hunt)");
}

void Hunt_OnMapStart()
{
	BotWalk_OnMapStart();
	s_iHunts = 0;
	s_fHuntMapAt = 0.0;
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_Hunt[client].on = false;
		s_fHuntSafeAt[client] = 0.0;
	}
}

/** A neutral bot is out: it hunts from now on. */
void Hunt_Start(int client)
{
	if (!s_cvHunt.BoolValue || !IsFakeClient(client) || g_bRobotServer)
	{
		return;
	}
	Hunt_Stop(client);
	if (s_iHunts == 0)
	{
		BotWalk_ResetCost();
	}
	Hunt fresh;
	fresh.on = true;
	fresh.since = GetGameTime();
	s_Hunt[client] = fresh;
	s_iHunts++;
	BotWalk_Reset(client);
}

/** It left, died or is no neutral one any more. */
void Hunt_Stop(int client)
{
	if (!s_Hunt[client].on)
	{
		return;
	}
	s_Hunt[client].on = false;
	s_iHunts--;
	if (IsClientInGame(client))
	{
		Hunt_Focus(client, 0);
	}
	LogMessage("Neutral hunt: %N is done after %.0f s: targets RED %d BLU %d, hunted RED %.0f s BLU %.0f s, damage RED %d BLU %d, %.1f s standing still and %.1f s by an objective with nobody in sight",
		client, GetGameTime() - s_Hunt[client].since, s_Hunt[client].targets[0], s_Hunt[client].targets[1],
		s_Hunt[client].seconds[0], s_Hunt[client].seconds[1], s_Hunt[client].damage[0], s_Hunt[client].damage[1],
		s_Hunt[client].idle, s_Hunt[client].byObjective);
	if (s_iHunts == 0)
	{
		LogMessage("Neutral hunt: %d path searches for all robots, %d without a way, %.2f ms each, the slowest %.2f ms",
			g_iBotWalkAsks, g_iBotWalkFails, g_iBotWalkAsks > 0 ? g_fBotWalkMs / float(g_iBotWalkAsks) : 0.0, g_fBotWalkWorst);
	}
}

/** The plugin steers this bot (false on a map without a nav mesh). */
bool Hunt_IsOn(int client)
{
	return s_Hunt[client].on && BotWalk_Ready();
}

/** Team of the player this robot hunts, 0 when it hunts nobody. */
int Hunt_TargetTeam(int client)
{
	int target = Hunt_Target(client);
	return target != 0 ? GetClientTeam(target) : 0;
}

static int Hunt_Target(int client)
{
	int target = s_Hunt[client].on && s_Hunt[client].target != 0 ? GetClientOfUserId(s_Hunt[client].target) : 0;
	return target != 0 && IsClientInGame(target) && IsPlayerAlive(target) ? target : 0;
}

public void Hunt_OnPlayerHurt(Event event, const char[] name, bool dontBroadcast)
{
	if (s_iHunts == 0)
	{
		return;
	}
	int by = event.GetInt("attacker"), hurt = event.GetInt("userid");
	int attacker = GetClientOfUserId(by), victim = GetClientOfUserId(hurt);
	if (attacker == 0 || victim == 0 || attacker == victim)
	{
		return;
	}
	if (s_Hunt[victim].on)
	{
		s_Hunt[victim].attacker = by;
		s_Hunt[victim].attackedAt = GetGameTime();
	}
	int team = GetClientTeam(victim) - 2;
	if (s_Hunt[attacker].on && team >= 0)
	{
		s_Hunt[attacker].damage[team] += event.GetInt("damageamount");
	}
}

/* ------------------------------- whom ------------------------------- */

/** A living player a neutral robot may hunt at all: not neutral, not hidden, not in or by a spawn. */
bool Hunt_Open(int client)
{
	if (!IsClientInGame(client) || !IsPlayerAlive(client) || GetClientTeam(client) < 2 || Neutral_IsNeutral(client)
		|| (GetEntityFlags(client) & FL_NOTARGET) != 0 || TF2_IsPlayerInCondition(client, TFCond_Cloaked)
		|| TF2_IsPlayerInCondition(client, TFCond_Stealthed) || TF2_IsPlayerInCondition(client, TFCond_HalloweenGhostMode))
	{
		return false;
	}
	float now = GetGameTime();
	if (now >= s_fHuntSafeAt[client]) // once a second, for every robot
	{
		s_fHuntSafeAt[client] = now + 1.0;
		if (now >= s_fHuntMapAt)
		{
			s_fHuntMapAt = now + HUNT_MAP_SECONDS;
			TitanSpots_ReadMap();
		}
		float pos[3];
		GetClientAbsOrigin(client, pos);
		s_bHuntSafe[client] = TitanSpots_InTrigger(pos, TITAN_SPOTS_ROOMS, 0.0) || Neutral_NearSpawn(pos);
	}
	return !s_bHuntSafe[client];
}

/** `other` may be the target of this robot; `team` above 0: only players of that team. */
static bool Hunt_May(int client, int other, int team, float now)
{
	if (other == client || !Hunt_Open(other) || (team != 0 && GetClientTeam(other) != team))
	{
		return false;
	}
	return s_Hunt[client].shunned != GetClientUserId(other) || now >= s_Hunt[client].shunUntil;
}

/** The team this guest must hunt, as the guests share one side: that of the first guest with a target; 0 = any. */
static int Hunt_SharedTeam(int client)
{
	if (!Guest_IsOut(client))
	{
		return 0;
	}
	for (int other = 1; other <= MaxClients; other++)
	{
		int team = Guest_IsOut(other) ? Hunt_TargetTeam(other) : 0;
		if (team != 0)
		{
			return other == client ? 0 : team;
		}
	}
	return 0;
}

static bool Hunt_Sees(int client, int other)
{
	float eyes[3], at[3];
	GetClientEyePosition(client, eyes);
	GetClientEyePosition(other, at);
	if (GetVectorDistance(eyes, at) > NEUTRAL_SIGHT_RANGE)
	{
		return false;
	}
	TR_TraceRayFilter(eyes, at, MASK_VISIBLE, RayType_EndPoint, Neutral_TraceWorld, client);
	return !TR_DidHit();
}

/** The nearest player it may hunt, one in sight first; 0 when there is none. */
static int Hunt_Nearest(int client, const float origin[3], int team, float now, bool &visible)
{
	int near[HUNT_NEAREST], count;
	float far[HUNT_NEAREST], at[3];
	float more = s_Hunt[client].seconds[0] - s_Hunt[client].seconds[1]; // RED was hunted so much longer
	for (int other = 1; other <= MaxClients; other++)
	{
		if (!Hunt_May(client, other, team, now))
		{
			continue;
		}
		GetClientAbsOrigin(other, at);
		float distance = GetVectorDistance(origin, at);
		if (GetClientTeam(other) == 2 ? more > HUNT_FAIR : more < -HUNT_FAIR)
		{
			distance *= 1.5;
		}
		int place = count < HUNT_NEAREST ? count++ : HUNT_NEAREST;
		for (; place > 0 && distance < far[place - 1]; place--)
		{
			if (place < HUNT_NEAREST)
			{
				near[place] = near[place - 1];
				far[place] = far[place - 1];
			}
		}
		if (place < HUNT_NEAREST)
		{
			near[place] = other;
			far[place] = distance;
		}
	}
	for (int i = 0; i < count; i++)
	{
		if (Hunt_Sees(client, near[i]))
		{
			visible = true;
			return near[i];
		}
	}
	visible = false;
	return count > 0 ? near[0] : 0;
}

/** Twice a second: is the target still the right one, who is next, and what goes into the log. */
static void Hunt_Think(int client, float now)
{
	float origin[3];
	GetClientAbsOrigin(client, origin);
	int team = Hunt_SharedTeam(client);
	int target = Hunt_Target(client);
	if (target != 0 && !Hunt_May(client, target, team, now))
	{
		target = 0;
	}
	s_Hunt[client].visible = target != 0 && Hunt_Sees(client, target);
	if (s_Hunt[client].visible)
	{
		s_Hunt[client].seenAt = now;
	}
	else if (target != 0 && now - s_Hunt[client].seenAt > HUNT_LOST)
	{
		Hunt_Shun(client, now);
		target = 0;
	}

	bool held = s_Hunt[client].visible && now - s_Hunt[client].pickedAt < HUNT_HOLD;
	int attacker = now - s_Hunt[client].attackedAt < HUNT_ATTACKED ? GetClientOfUserId(s_Hunt[client].attacker) : 0;
	if (attacker != 0 && attacker != target && !held && Hunt_May(client, attacker, team, now))
	{
		Hunt_Take(client, attacker, origin, Hunt_Sees(client, attacker), "attacker", now);
	}
	else if (target == 0 || (!s_Hunt[client].visible && now - s_Hunt[client].seenAt > HUNT_UNSEEN))
	{
		bool visible;
		int next = Hunt_Nearest(client, origin, team, now, visible);
		if (next != 0 && next != target && (target == 0 || visible))
		{
			Hunt_Take(client, next, origin, visible, "nearest", now);
		}
		else if (target == 0)
		{
			Hunt_Nobody(client, now);
		}
	}
	Hunt_Count(client, origin);
}

static void Hunt_Take(int client, int target, const float origin[3], bool visible, const char[] why, float now)
{
	float at[3];
	GetClientAbsOrigin(target, at);
	int team = GetClientTeam(target);
	s_Hunt[client].target = GetClientUserId(target);
	s_Hunt[client].pickedAt = now;
	s_Hunt[client].seenAt = now;
	s_Hunt[client].visible = visible;
	s_Hunt[client].roaming = false;
	s_Hunt[client].targets[team - 2]++;
	BotWalk_Forget(client);
	Hunt_Focus(client, target);
	LogMessage("Neutral hunt: %N hunts #%d (%s), %s, %.0f units away, %s", client, s_Hunt[client].target,
		team == 2 ? "RED" : "BLU", why, GetVectorDistance(origin, at), visible ? "in sight" : "out of sight");
}

/** It cannot get to its target: it leaves that one alone for a while. */
static void Hunt_Shun(int client, float now)
{
	s_Hunt[client].shunned = s_Hunt[client].target;
	s_Hunt[client].shunUntil = now + HUNT_SHUN;
	s_Hunt[client].target = 0;
	s_Hunt[client].visible = false;
}

/** Nobody to hunt: a random place of the map to walk to, away from objectives. */
static void Hunt_Nobody(int client, float now)
{
	if (s_Hunt[client].target != 0)
	{
		s_Hunt[client].target = 0;
		Hunt_Focus(client, 0);
	}
	if (s_Hunt[client].roaming || now < s_Hunt[client].roamAt)
	{
		return;
	}
	s_Hunt[client].roamAt = now + 5.0;
	TitanSpotOptions opt;
	opt.Init();
	opt.objectiveClear = 512.0;
	opt.side = TitanSpotSide_Any;
	opt.remember = false;
	float spots[1][3];
	TitanSpotSource sources[1];
	if (TitanSpots_Find(spots, sources, opt) == 1)
	{
		s_Hunt[client].roam = spots[0];
		s_Hunt[client].roaming = true;
		BotWalk_Forget(client);
	}
}

/** A Medic would heal its side of the moment: it sees nobody but its target. The other classes look for themselves. */
static void Hunt_Focus(int client, int target)
{
	if (TF2_GetPlayerClass(client) == TFClass_Medic)
	{
		BotWalk_Focus(client, target);
	}
}

/** What the last half second goes into the log as. */
static void Hunt_Count(int client, const float origin[3])
{
	int team = Hunt_TargetTeam(client);
	if (team != 0)
	{
		s_Hunt[client].seconds[team - 2] += HUNT_THINK;
	}
	bool still = GetVectorDistance(origin, s_Hunt[client].last) < BOTWALK_STILL;
	s_Hunt[client].last = origin;
	if (s_Hunt[client].visible)
	{
		return;
	}
	if (still)
	{
		s_Hunt[client].idle += HUNT_THINK;
	}
	for (int i = 0; i < g_iTitanSpotsObjectiveCount; i++)
	{
		if (GetVectorDistance(origin, g_flTitanSpotsObjectives[i]) < HUNT_BY_OBJECTIVE)
		{
			s_Hunt[client].byObjective += HUNT_THINK;
			return;
		}
	}
}

/* ------------------------------- where to ------------------------------- */

/** How near a robot goes to a target in sight. */
static float Hunt_Range(int client)
{
	int melee = GetPlayerWeaponSlot(client, 2);
	if (melee > MaxClients && GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon") == melee)
	{
		return 40.0;
	}
	switch (TF2_GetPlayerClass(client))
	{
		case TFClass_Pyro, TFClass_Spy: return 120.0;
		case TFClass_Scout: return 200.0;
		case TFClass_Engineer: return 300.0;
		case TFClass_Medic: return 350.0;
		case TFClass_Sniper: return 2500.0;
	}
	return 500.0;
}

/** OnPlayerRunCmd (escort.sp) of every bot that is no escort: the walking keys of a robot that hunts. */
Action Hunt_RunCmd(int client, int &buttons, float vel[3], float angles[3])
{
	if (!s_Hunt[client].on || !IsPlayerAlive(client) || !BotWalk_Ready())
	{
		return Plugin_Continue;
	}
	float now = GetGameTime();
	if (now >= s_Hunt[client].thinkAt)
	{
		s_Hunt[client].thinkAt = now + HUNT_THINK;
		if (!Neutral_IsNeutral(client))
		{
			Hunt_Stop(client);
			return Plugin_Continue;
		}
		Hunt_Think(client, now);
	}

	float origin[3], goal[3], step[3], want[3];
	GetClientAbsOrigin(client, origin);
	int target = Hunt_Target(client), how;
	bool walking, fight = target != 0 && s_Hunt[client].visible;
	if (target != 0)
	{
		GetClientAbsOrigin(target, goal);
		walking = BotWalk_Step(client, origin, goal, fight ? Hunt_Range(client) : 40.0, step, how);
	}
	else if (s_Hunt[client].roaming)
	{
		goal = s_Hunt[client].roam;
		walking = BotWalk_Step(client, origin, goal, 100.0, step, how);
		s_Hunt[client].roaming = walking || GetVectorDistance(origin, goal) > 100.0;
	}

	if ((buttons & IN_ATTACK) == 0 && (fight || walking)) // while it shoots, its brain has the view
	{
		float eyes[3], at[3], dir[3];
		GetClientEyePosition(client, eyes);
		if (fight)
		{
			GetClientEyePosition(target, at);
		}
		else
		{
			at = step;
			at[2] = eyes[2];
		}
		MakeVectorFromPoints(eyes, at, dir);
		GetVectorAngles(dir, want);
		if (!fight || FloatAbs(Titan_AngleDiff(want[1], angles[1])) > 35.0)
		{
			Titan_TurnTo(angles, want, 9.0);
		}
	}
	bool strafe = fight && TF2_GetPlayerClass(client) != TFClass_Sniper;
	if (!BotWalk_Move(client, origin, walking, step, how, strafe, angles[1], buttons, vel))
	{
		s_Hunt[client].roaming = false; // it is stuck: another target or another place
		if (target != 0)
		{
			Hunt_Shun(client, now);
		}
	}
	return Plugin_Changed;
}

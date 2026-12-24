// titan-mvm: a tank that is stuck or fell off its path no longer holds up the wave (#1853). On
// Hellburg 15 tanks drove off their path into a pit where nobody could shoot them, and the wave
// never ended.
//
// Every second of a wave, on every mvm_ map (titan_mvm_unstick), each living tank_boss is judged by
// its position (tank-stuck-pure.sp): it gets nowhere although it has speed, it is far beside or
// below its path, or it falls. Such a tank loses its health in TANKSTUCK_DRAIN seconds and is then
// killed the way TF2 kills its own tanks (crushed by the world): the wave count goes down, the
// mission's kill output fires and the tank bar goes away. Nobody gets the reward for a kill. One
// that is out of the world is killed at once. One that drives well again is let go, once.
// Left alone: a tank that is switched off, has no speed, is carried by the map, or stands at the end
// of its path with its bomb. One behind a door, a brush or another tank gets a minute.
//
// One chat line for tanks that go together, at most every TANKSTUCK_QUIET seconds, and one log line
// for each tank. titan-mvm.sp calls TankStuck_Init and TankStuck_OnMapStart, entities.sp calls
// TankStuck_OnTank.

#define TANKSTUCK_QUIET 20.0
#define TANKSTUCK_NODES 2048     // most path_track nodes read
#define TANKSTUCK_JUMP 1500.0    // units in one look: the map put it somewhere else
#define TANKSTUCK_FLOOR 4096.0   // how far down the floor under its path is looked for
#define TANKSTUCK_AHEAD 48.0     // what is this close ahead of it is in its way

enum struct TankWatch
{
	int ref;
	float last[3];     // position at the last look
	float anchor[3];   // position at the start of this window
	int looks;         // of this window
	float way;         // what its speed gave in this window
	float peak;        // the furthest it got from the anchor in this window
	int windows;       // in a row it got nowhere
	bool blocked;      // something that can go away was in its way in one of them
	bool onPath;       // it was on its path once
	int off;
	int falls;
	int reason;        // TANKSTUCK_NONE: it is not going
	int drained;       // looks of the drain
	int start;         // health when the drain began
	int fine;          // looks in a row it drove well during the drain
	bool spared;
}

enum struct TankPiece // of a path, from a node to its next one
{
	float a[3];
	float b[3];
	bool last;         // the path ends at b
}

static ArrayList s_hTankWatch;
static ArrayList s_hTankPath;
static bool s_bTankSwitch;     // the on/off byte was where it should be on a new tank
static float s_fTankSaid;      // game time of the last chat line

void TankStuck_Init()
{
	s_hTankWatch = new ArrayList(sizeof(TankWatch));
	s_hTankPath = new ArrayList(sizeof(TankPiece));
	CreateTimer(1.0, Timer_TankStuck, _, TIMER_REPEAT);
}

void TankStuck_OnMapStart()
{
	TankStuck_Forget();
	s_fTankSaid = 0.0;
	if (Mvm_MapContains("mvm_"))
	{
		LogMessage("titan-mvm: tank watch loaded: a tank that is stuck, falls or leaves its path loses its health in %d s and is killed (#1853)", TANKSTUCK_DRAIN);
	}
}

static void TankStuck_Forget()
{
	s_hTankWatch.Clear();
	s_hTankPath.Clear();
}

/** A tank spawned (Hook_TankSpawn): it is on unless the map says start_disabled, which shows whether the byte is the right one. */
void TankStuck_OnTank(int tank)
{
	int offset = FindDataMapInfo(tank, "m_startDisabled");
	if (offset > 0 && GetEntProp(tank, Prop_Data, "m_startDisabled") == 0)
	{
		s_bTankSwitch = GetEntData(tank, offset + 4, 1) == 1;
	}
}

/** The Enable and Disable inputs. m_isEnabled is the byte after m_startDisabled and has no name of its own. */
static bool TankStuck_Enabled(int tank)
{
	int offset = FindDataMapInfo(tank, "m_startDisabled");
	if (offset <= 0 || GetEntData(tank, offset + 4, 1) != 0)
	{
		return true;
	}
	return !s_bTankSwitch && GetEntProp(tank, Prop_Data, "m_startDisabled") == 0;
}

public Action Timer_TankStuck(Handle timer)
{
	int tank = Walls_Running() ? FindEntityByClassname(-1, "tank_boss") : -1;
	if (tank == -1)
	{
		TankStuck_Forget();
		return Plugin_Continue;
	}
	if (s_hTankPath.Length == 0)
	{
		TankStuck_ReadPath();
	}
	for (int i = s_hTankWatch.Length - 1; i >= 0; i--)
	{
		if (EntRefToEntIndex(s_hTankWatch.Get(i, TankWatch::ref)) == INVALID_ENT_REFERENCE)
		{
			s_hTankWatch.Erase(i);
		}
	}
	int count = 0;
	int reason = TANKSTUCK_NONE;
	while (tank != -1)
	{
		int next = FindEntityByClassname(tank, "tank_boss");
		int why = TankStuck_Look(tank);
		if (why != TANKSTUCK_NONE)
		{
			reason = count == 0 || reason == why ? why : TANKSTUCK_STILL;
			count++;
		}
		tank = next;
	}
	if (count > 0 && (s_fTankSaid <= 0.0 || GetGameTime() - s_fTankSaid >= TANKSTUCK_QUIET))
	{
		s_fTankSaid = GetGameTime();
		char line[192];
		TankStuck_Chat(count, reason, TITAN_COLOR_GOLD, TITAN_COLOR_DEFAULT, line, sizeof(line));
		Titan_PrintPlainAll("%s", line);
	}
	return Plugin_Continue;
}

/** One second of one tank. Returns why it starts to go now, TANKSTUCK_NONE when nothing new happened. */
static int TankStuck_Look(int tank)
{
	int health = GetEntProp(tank, Prop_Data, "m_iHealth");
	if (health <= 0)
	{
		return TANKSTUCK_NONE;
	}
	float at[3];
	GetEntPropVector(tank, Prop_Data, "m_vecAbsOrigin", at);
	int ref = EntIndexToEntRef(tank);
	int slot = s_hTankWatch.FindValue(ref, TankWatch::ref);
	TankWatch watch;
	if (slot == -1)
	{
		watch.ref = ref;
		watch.last = at;
		TankStuck_Window(watch, at);
		slot = s_hTankWatch.PushArray(watch, sizeof(watch));
	}
	else
	{
		s_hTankWatch.GetArray(slot, watch, sizeof(watch));
	}
	int why = TankStuck_Judge(tank, watch, at, health);
	watch.last = at;
	s_hTankWatch.SetArray(slot, watch, sizeof(watch));
	return why;
}

static void TankStuck_Window(TankWatch watch, const float at[3])
{
	watch.anchor = at;
	watch.looks = 0;
	watch.way = 0.0;
	watch.peak = 0.0;
}

static int TankStuck_Judge(int tank, TankWatch watch, const float at[3], int health)
{
	float speed = HasEntProp(tank, Prop_Data, "m_speed") ? GetEntPropFloat(tank, Prop_Data, "m_speed") : 0.0;
	bool out = TankStuck_OutOfWorld(at);
	if (!out && TankStuck_Held(TankStuck_Enabled(tank), speed, GetEntPropEnt(tank, Prop_Data, "m_pParent") != -1, TankStuck_AtEnd(at, speed)))
	{
		TankStuck_Window(watch, at);
		watch.windows = 0;
		watch.blocked = false;
		watch.off = 0;
		watch.falls = 0;
		if (watch.reason != TANKSTUCK_NONE)
		{
			TankStuck_Stop(tank, watch, at, "stands on purpose");
		}
		return TANKSTUCK_NONE;
	}

	float moved = GetVectorDistance(at, watch.last);
	if (moved > TANKSTUCK_JUMP && moved > speed * 2.0)
	{
		watch.onPath = false;
		TankStuck_Window(watch, at);
	}
	bool falls = TankStuck_Falls(watch.last[2] - at[2], speed);
	bool on = out ? false : TankStuck_OnPath(at);
	watch.falls = falls ? watch.falls + 1 : 0;
	watch.onPath = watch.onPath || on;
	watch.off = !on && watch.onPath ? watch.off + 1 : 0;
	TankStuck_Count(tank, watch, at, speed);

	if (watch.reason != TANKSTUCK_NONE)
	{
		bool fine = !out && on && !falls && TankStuck_Moves(moved, TankStuck_Way(speed, 1));
		watch.fine = fine ? watch.fine + 1 : 0;
		if (TankStuck_Spared(watch.fine, watch.spared))
		{
			watch.spared = true;
			TankStuck_Stop(tank, watch, at, "drives again");
			return TANKSTUCK_NONE;
		}
		TankStuck_Drain(tank, watch, health, out);
		return TANKSTUCK_NONE;
	}

	int reason = TankStuck_Reason(out, watch.falls, watch.off, watch.windows, watch.blocked);
	if (reason == TANKSTUCK_NONE)
	{
		return TANKSTUCK_NONE;
	}
	watch.reason = reason;
	watch.start = health;
	watch.drained = 0;
	watch.fine = 0;
	char why[24], map[64], mission[64];
	TankStuck_Why(reason, why, sizeof(why));
	GetCurrentMap(map, sizeof(map));
	Mvm_Popfile(mission, sizeof(mission));
	LogMessage("titan-mvm: tank %d %s at %.0f %.0f %.0f, speed %.0f, health %d of %d: %s, on %s, mission %s, wave %d of %d (#1853)",
		tank, why, at[0], at[1], at[2], speed, health, GetEntProp(tank, Prop_Data, "m_iMaxHealth"),
		out ? "killed" : "its health runs out", map, mission, Mvm_CurrentWave(), Mvm_TotalWaves());
	TankStuck_Drain(tank, watch, health, out);
	return reason;
}

/** Counts the windows in which the tank got nowhere. The furthest point counts, so one that circles a point it cannot reach stands too. */
static void TankStuck_Count(int tank, TankWatch watch, const float at[3], float speed)
{
	watch.way += TankStuck_Way(speed, 1);
	float away = GetVectorDistance(at, watch.anchor);
	if (away > watch.peak)
	{
		watch.peak = away;
	}
	if (++watch.looks < TANKSTUCK_WINDOW)
	{
		return;
	}
	if (TankStuck_Moves(watch.peak, watch.way))
	{
		watch.windows = 0;
		watch.blocked = false;
	}
	else
	{
		watch.windows++;
		int blocker = TankStuck_Blocker(tank, at);
		watch.blocked = watch.blocked || blocker != -1;
		if (blocker != -1 && TankStuck_IsTank(blocker))
		{
			float there[3];
			GetEntPropVector(blocker, Prop_Data, "m_vecAbsOrigin", there);
			if (TankStuck_AtEnd(there, speed))
			{
				watch.windows = 0; // the one ahead deploys its bomb
			}
		}
	}
	TankStuck_Window(watch, at);
}

/** Takes health like any damage, so the tank bar and the mission's health outputs follow; the last step kills. */
static void TankStuck_Drain(int tank, TankWatch watch, int health, bool out)
{
	watch.drained++;
	if (out || watch.drained > TANKSTUCK_DRAIN)
	{
		ScaleTank_Drained(tank, 0);
		if (watch.drained > TANKSTUCK_DRAIN + 1)
		{
			// The kill did not work a second ago: TF2's own input for it.
			SetVariantInt(health);
			AcceptEntityInput(tank, "RemoveHealth");
			return;
		}
		if (out)
		{
			watch.drained = TANKSTUCK_DRAIN + 1;
		}
		SDKHooks_TakeDamage(tank, 0, 0, 9999999.0 + float(health) * 2.0, DMG_CRUSH);
		return;
	}
	int left = TankStuck_Left(watch.start, watch.drained);
	if (health <= left)
	{
		return; // the team shot more off it
	}
	ScaleTank_Drained(tank, left);
	SDKHooks_TakeDamage(tank, 0, 0, float(health - left), DMG_GENERIC);
	if (IsValidEntity(tank) && GetEntProp(tank, Prop_Data, "m_iHealth") > left)
	{
		SetEntProp(tank, Prop_Data, "m_iHealth", left);
	}
}

static void TankStuck_Stop(int tank, TankWatch watch, const float at[3], const char[] why)
{
	LogMessage("titan-mvm: tank %d %s at %.0f %.0f %.0f and keeps its %d health (#1853)", tank, why, at[0], at[1], at[2], GetEntProp(tank, Prop_Data, "m_iHealth"));
	watch.reason = TANKSTUCK_NONE;
	watch.windows = 0;
	watch.blocked = false;
	watch.off = 0;
	watch.falls = 0;
	TankStuck_Window(watch, at);
}

static bool TankStuck_OutOfWorld(const float at[3])
{
	if (at[0] != at[0] || at[1] != at[1] || at[2] != at[2])
	{
		return true;
	}
	float mins[3];
	GetEntPropVector(0, Prop_Send, "m_WorldMins", mins);
	return at[2] < mins[2] - 64.0;
}

/** Every path_track with its next node and its other next node. Maps without any have no path to leave. */
static void TankStuck_ReadPath()
{
	static const char fields[][] = { "m_pnext", "m_paltpath" };
	int node = -1;
	for (int count = 0; count < TANKSTUCK_NODES && (node = FindEntityByClassname(node, "path_track")) != -1; count++)
	{
		TankPiece piece;
		GetEntPropVector(node, Prop_Data, "m_vecAbsOrigin", piece.a);
		bool leads = false;
		for (int i = 0; i < sizeof(fields); i++)
		{
			int next = HasEntProp(node, Prop_Data, fields[i]) ? GetEntPropEnt(node, Prop_Data, fields[i]) : -1;
			if (next == -1)
			{
				continue;
			}
			leads = true;
			piece.last = false;
			GetEntPropVector(next, Prop_Data, "m_vecAbsOrigin", piece.b);
			s_hTankPath.PushArray(piece, sizeof(piece));
		}
		if (!leads)
		{
			piece.b = piece.a;
			piece.last = true;
			s_hTankPath.PushArray(piece, sizeof(piece));
		}
	}
}

/** At the end of a path: it deploys its bomb there and does not move again. */
static bool TankStuck_AtEnd(const float at[3], float speed)
{
	float reach = TankStuck_EndReach(speed);
	TankPiece piece;
	for (int i = 0; i < s_hTankPath.Length; i++)
	{
		if (!s_hTankPath.Get(i, TankPiece::last))
		{
			continue;
		}
		s_hTankPath.GetArray(i, piece, sizeof(piece));
		float near[3];
		if (TankStuck_Beside(at, piece.a, piece.b, near) <= reach && !TankStuck_Below(at[2], near[2], TankStuck_FloorAt(near)))
		{
			return true;
		}
	}
	return false;
}

/** Near a piece of any path and not under it. True on a map without paths. */
static bool TankStuck_OnPath(const float at[3])
{
	int count = s_hTankPath.Length;
	TankPiece piece;
	for (int i = 0; i < count; i++)
	{
		s_hTankPath.GetArray(i, piece, sizeof(piece));
		float near[3];
		if (TankStuck_Beside(at, piece.a, piece.b, near) > TANKSTUCK_SIDE)
		{
			continue;
		}
		// The floor is only looked for when the tank is under the path itself.
		if (!TankStuck_Below(at[2], near[2], near[2]) || !TankStuck_Below(at[2], near[2], TankStuck_FloorAt(near)))
		{
			return true;
		}
	}
	return count == 0;
}

/** The height of the ground under a point of a path; the point's own when it is in the ground or nothing is below it. */
static float TankStuck_FloorAt(const float near[3])
{
	float from[3], to[3];
	from = near;
	from[2] += 16.0;
	to = near;
	to[2] -= TANKSTUCK_FLOOR;
	Handle trace = TR_TraceRayFilterEx(from, to, MASK_SOLID, RayType_EndPoint, TankStuck_Ground);
	float height = near[2];
	if (TR_DidHit(trace) && !TR_StartSolid(trace))
	{
		float end[3];
		TR_GetEndPosition(end, trace);
		height = end[2];
	}
	delete trace;
	return height;
}

/** The map, its props and brushes: no players, buildings or tanks. */
public bool TankStuck_Ground(int entity, int contentsMask)
{
	if (entity == 0)
	{
		return true;
	}
	if (entity <= MaxClients || !IsValidEntity(entity))
	{
		return false;
	}
	char class[64];
	GetEntityClassname(entity, class, sizeof(class));
	return strncmp(class, "func_", 5) == 0 || strncmp(class, "prop_", 5) == 0;
}

/** Something ahead of the tank that may go away (a door, a brush, a prop, another tank), -1 when there is nothing. */
static int TankStuck_Blocker(int tank, const float at[3])
{
	float mins[3], maxs[3], angles[3], ahead[3], from[3], to[3];
	GetEntPropVector(tank, Prop_Send, "m_vecMins", mins);
	GetEntPropVector(tank, Prop_Send, "m_vecMaxs", maxs);
	GetEntPropVector(tank, Prop_Data, "m_angAbsRotation", angles);
	angles[0] = 0.0;
	angles[2] = 0.0;
	GetAngleVectors(angles, ahead, NULL_VECTOR, NULL_VECTOR);
	from = at;
	from[2] += 18.0; // a tank drives up a step
	ScaleVector(ahead, TANKSTUCK_AHEAD);
	AddVectors(from, ahead, to);
	Handle trace = TR_TraceHullFilterEx(from, to, mins, maxs, MASK_SOLID, TankStuck_InTheWay, tank);
	int hit = TR_DidHit(trace) || TR_StartSolid(trace) ? TR_GetEntityIndex(trace) : -1;
	delete trace;
	return hit > MaxClients ? hit : -1;
}

public bool TankStuck_InTheWay(int entity, int contentsMask, any tank)
{
	return entity > 0 && entity != tank && (TankStuck_Ground(entity, contentsMask) || TankStuck_IsTank(entity));
}

static bool TankStuck_IsTank(int entity)
{
	char class[64];
	return entity > MaxClients && IsValidEntity(entity) && GetEntityClassname(entity, class, sizeof(class)) && StrEqual(class, "tank_boss");
}

// titan-missions: the rogue Tank's rules (#1182, Renown's renowntf/renown#281
// item 3) with no game state: its health, the route it may take, its speed,
// where it is on its route, how it turns, how its tracks are held to its body
// and how fast they turn, its hit box, who it shoves aside and the result.
// Tested alone by tests/test-titan-missions-sq-tank.sp; the
// kind is sidequest-tank.sp. Everything here is `stock`. Needs <titan/common/number>.

#define SQ_TANK_HEALTH_BASE 4000   // health with one defender
#define SQ_TANK_HEALTH_PER 1500    // and this much more for every defender past the first
#define SQ_TANK_HEALTH_MOST 12000
#define SQ_TANK_ROUTE_MIN 1200.0   // a route shorter than this is no chase
#define SQ_TANK_ROUTE_MAX 4500.0   // and a longer one does not fit the clock
#define SQ_TANK_STOP 150.0         // it stops this far before the cache (it would drive into it)
#define SQ_TANK_ARRIVE_SHARE 0.75  // undamaged, it reaches the cache after this part of the clock
#define SQ_TANK_SPEED_MIN 30.0
#define SQ_TANK_SPEED_MAX 90.0     // a wave Tank drives 75
#define SQ_TANK_BOX_DEFAULT 80.0   // half the hit box's side when the model has no bounds
#define SQ_TANK_MERGE 0x201        // EF_BONEMERGE | EF_PARENT_ANIMATES
#define SQ_TANK_TRACK_ANIM "forward"   // the turning sequence of TF2's track models
#define SQ_TANK_TRACK_SPEED 80.0   // TF2's own Tank plays it at normal rate at this speed
#define SQ_TANK_TRACK_SIDE 56.221  // and has its tracks this far left and right of its middle

/** The Tank's health: SQ_TANK_HEALTH_BASE and SQ_TANK_HEALTH_PER for every defender past the first, at most SQ_TANK_HEALTH_MOST. */
stock int SideQuestTank_Health(int defenders)
{
	return SideQuest_ScaledCount(SQ_TANK_HEALTH_BASE, SQ_TANK_HEALTH_PER, defenders, SQ_TANK_HEALTH_MOST);
}

/** The chat line when it comes, "Rogue Tank incoming: 11,500 health", its first words in `color` (#1694). */
stock void SideQuestTank_SpawnLine(int health, const char[] color, const char[] reset, char[] out, int maxlen)
{
	char number[16];
	Titan_FormatNumber(health, number, sizeof(number));
	FormatEx(out, maxlen, "%sRogue Tank incoming%s: %s health", color, reset, number);
}

/** A nav route (start to cache) the Tank may take: long enough to be a chase, short enough for the clock. */
stock bool SideQuestTank_RouteFits(float length)
{
	return length >= SQ_TANK_ROUTE_MIN && length <= SQ_TANK_ROUTE_MAX;
}

/** How far it drives on a route of `length`: it stops SQ_TANK_STOP short of the cache. */
stock float SideQuestTank_DriveLength(float length)
{
	float drive = length - SQ_TANK_STOP;
	return drive > 0.0 ? drive : 0.0;
}

/**
 * Its speed (units a second) for a drive of `drive` on a clock of `seconds`:
 * undamaged it gets there after SQ_TANK_ARRIVE_SHARE of the clock, never
 * slower than SQ_TANK_SPEED_MIN nor faster than SQ_TANK_SPEED_MAX.
 */
stock float SideQuestTank_Speed(float drive, int seconds)
{
	if (seconds <= 0)
	{
		return SQ_TANK_SPEED_MAX;
	}
	float speed = drive / (float(seconds) * SQ_TANK_ARRIVE_SHARE);
	if (speed < SQ_TANK_SPEED_MIN)
	{
		return SQ_TANK_SPEED_MIN;
	}
	return speed > SQ_TANK_SPEED_MAX ? SQ_TANK_SPEED_MAX : speed;
}

/**
 * Which of `count` route segments (their `lengths`) it is on after driving
 * `done` units; `along` gets the part of that segment behind it (0 to 1).
 * Past the end: the last segment, along 1.
 */
stock int SideQuestTank_Segment(const float[] lengths, int count, float done, float &along)
{
	along = 0.0;
	if (count <= 0)
	{
		return 0;
	}
	float left = done > 0.0 ? done : 0.0;
	for (int i = 0; i < count; i++)
	{
		if (left <= lengths[i] || i == count - 1)
		{
			along = lengths[i] > 0.0 ? left / lengths[i] : 1.0;
			if (along > 1.0)
			{
				along = 1.0;
			}
			return i;
		}
		left -= lengths[i];
	}
	return count - 1;
}

/** Its yaw after one step from `yaw` toward `want`, turning at most `most` degrees the short way (-180 to 180). */
stock float SideQuestTank_Turn(float yaw, float want, float most)
{
	float diff = want - yaw;
	while (diff > 180.0)
	{
		diff -= 360.0;
	}
	while (diff < -180.0)
	{
		diff += 360.0;
	}
	if (diff > most)
	{
		diff = most;
	}
	else if (diff < -most)
	{
		diff = -most;
	}
	float turned = yaw + diff;
	while (turned > 180.0)
	{
		turned -= 360.0;
	}
	while (turned <= -180.0)
	{
		turned += 360.0;
	}
	return turned;
}

/**
 * Holds `track` to the body `tank` as TF2's own Tank does (the engine's
 * FollowEntity): parented, no movement of its own, bone merged. Players' PCs
 * merge an entity's bones only while its move type is NONE. A spawned
 * prop_dynamic has PUSH and the SetParent input leaves it, so without this
 * both tracks stand full size in the middle of the body (#1671). Merged they
 * sit on the body's own track bones, at its scale. They stand still until
 * SideQuestTank_TrackRate sets their rate.
 */
stock void SideQuestTank_Hold(int tank, int track)
{
	float zero[3];
	SetVariantString("!activator");
	AcceptEntityInput(track, "SetParent", tank, track);
	SetEntityMoveType(track, MOVETYPE_NONE);
	SetEntProp(track, Prop_Send, "m_fEffects", GetEntProp(track, Prop_Send, "m_fEffects") | SQ_TANK_MERGE);
	TeleportEntity(track, zero, zero, NULL_VECTOR);
	SetVariantString(SQ_TANK_TRACK_ANIM);
	AcceptEntityInput(track, "SetAnimation");
	SetEntPropFloat(track, Prop_Send, "m_flPlaybackRate", 0.0);
}

/** Is `track` held to `tank`: all that players' PCs need to draw it on the body's bones? */
stock bool SideQuestTank_Held(int tank, int track)
{
	return GetEntPropEnt(track, Prop_Send, "moveparent") == tank && GetEntityMoveType(track) == MOVETYPE_NONE
		&& (GetEntProp(track, Prop_Send, "m_fEffects") & SQ_TANK_MERGE) == SQ_TANK_MERGE;
}

/**
 * The playback rate of its `left` or right track while it drives `speed`
 * units and turns `turn` degrees (left is positive) a second, at `scale`: as
 * TF2's own Tank, from the ground that passes under that track, so the outer
 * one turns faster in a bend.
 */
stock float SideQuestTank_TrackRate(float speed, float turn, float scale, bool left)
{
	float side = DegToRad(turn) * SQ_TANK_TRACK_SIDE * scale;
	float ground = left ? speed - side : speed + side;
	return FloatAbs(ground) / (SQ_TANK_TRACK_SPEED * scale);
}

/** Health left after a hit of `damage` (rounded up, nothing below 0). */
stock int SideQuestTank_Hit(int health, float damage)
{
	if (damage <= 0.0)
	{
		return health;
	}
	int left = health - RoundToCeil(damage);
	return left < 0 ? 0 : left;
}

/**
 * Its hit box from the model's bounds (`mins`, `maxs`) at `scale`: a square
 * footprint around its origin (a bounding box does not turn with the Tank),
 * its side the average of the model's width and length, at the model's
 * height. A model with no bounds gets SQ_TANK_BOX_DEFAULT. Returns half the
 * side.
 */
stock float SideQuestTank_Box(const float mins[3], const float maxs[3], float scale, float boxMins[3], float boxMaxs[3])
{
	float width = maxs[0] - mins[0];
	float depth = maxs[1] - mins[1];
	float height = maxs[2] - mins[2];
	float half = (width + depth) * 0.25 * scale;
	boxMins[2] = mins[2] * scale;
	boxMaxs[2] = maxs[2] * scale;
	if (width <= 0.0 || depth <= 0.0 || height <= 0.0)
	{
		half = SQ_TANK_BOX_DEFAULT;
		boxMins[2] = 0.0;
		boxMaxs[2] = SQ_TANK_BOX_DEFAULT * 1.5;
	}
	boxMins[0] = -half;
	boxMins[1] = -half;
	boxMaxs[0] = half;
	boxMaxs[1] = half;
	return half;
}

/**
 * Is a player (`dx`, `dy`, `dz` from the Tank's origin to the player's feet)
 * in its way: within `half` plus a player's width sideways, and from a
 * player's height below it to just under its roof (`top`)? A player on the
 * roof rides along.
 */
stock bool SideQuestTank_InWay(float dx, float dy, float dz, float half, float top)
{
	float reach = half + 24.0;
	return dx > -reach && dx < reach && dy > -reach && dy < reach && dz > -72.0 && dz < top - 16.0;
}

/** 1 destroyed (it wins over reaching the cache in the same step), -1 at the cache or out of time, 0 driving. */
stock int SideQuestTank_Result(int health, bool arrived, bool timeUp)
{
	if (health <= 0)
	{
		return 1;
	}
	return arrived || timeUp ? -1 : 0;
}

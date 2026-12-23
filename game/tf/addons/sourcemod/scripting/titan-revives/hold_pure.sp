// The rules of the respawn hold (#1680), without engine calls so the tests can
// run them (tests/test-titan-revives.sp). hold.sp feeds one step per tick.
//
//   Hold_None      nobody revives: TF2 respawns the player as always
//   Hold_Reviving  a teammate revives: the respawn waits
//   Hold_Grace     the reviver left or died: it waits titan_revive_hold_grace longer
//   Hold_Over      no more hold for this death (the limit, or the player's own choice)
//
// Only the time after TF2's own respawn time counts as waiting: a revive while
// the respawn timer still runs costs the player nothing.

enum
{
	Hold_None = 0,
	Hold_Reviving,
	Hold_Grace,
	Hold_Over
};

/** What a step asks the caller to do. */
enum
{
	HoldStep_None = 0,   // nothing: no hold
	HoldStep_Hold,       // keep the respawn waiting
	HoldStep_Stopped,    // the grace time is over: end the hold
	HoldStep_Limit       // the longest wait is reached: end the hold for this death
};

enum struct ReviveHold
{
	int phase;
	bool due;           // TF2's respawn time passed: the player waits for the revive only
	float nextSpawn;    // that time, as TF2 published it before it passed (0.0 = not known)
	float graceEnds;
	float waited;       // seconds waited after nextSpawn in this death, over every revive
	float seen;         // time of the last step

	/** This hold ends; `over` = no other one in this death. The time waited stays counted. */
	void Stop(bool over)
	{
		this.phase = over ? Hold_Over : Hold_None;
		this.due = false;
		this.nextSpawn = 0.0;
		this.graceEnds = 0.0;
		this.seen = 0.0;
	}

	/** A new life, or a new player in the slot. */
	void Reset()
	{
		this.waited = 0.0;
		this.Stop(false);
	}

	bool Active()
	{
		return this.phase == Hold_Reviving || this.phase == Hold_Grace;
	}
}

/**
 * One tick of a dead player with a revive marker.
 *
 * @param reviving    A teammate revives them now.
 * @param canSpawn    The death animation is over: TF2 respawns nobody before that.
 * @param nextSpawn   When TF2 respawns them next, 0.0 when it does not say.
 * @param grace       Seconds the respawn still waits after the reviver left.
 * @param limit       Longest wait in one death.
 */
int Hold_Step(ReviveHold hold, float now, bool reviving, bool canSpawn, float nextSpawn, float grace, float limit)
{
	if (hold.phase == Hold_Over || (hold.phase == Hold_None && !reviving))
	{
		return HoldStep_None;
	}
	float step = hold.phase == Hold_None ? 0.0 : now - hold.seen;
	hold.seen = now;
	// TF2 moves its time on to the next wave once it passed: keep the one that passed.
	if (hold.nextSpawn <= 0.0 || now < hold.nextSpawn)
	{
		hold.nextSpawn = nextSpawn;
	}
	if (canSpawn && hold.nextSpawn > 0.0 && now >= hold.nextSpawn)
	{
		hold.due = true;
	}
	if (hold.due && now - hold.nextSpawn < step)
	{
		step = now - hold.nextSpawn;
	}
	// Without a known time every second counts, so the limit always ends a hold.
	if (step > 0.0 && canSpawn && (hold.due || hold.nextSpawn <= 0.0))
	{
		hold.waited += step;
	}
	if (hold.waited >= limit)
	{
		return HoldStep_Limit;
	}
	if (reviving)
	{
		hold.phase = Hold_Reviving;
		hold.graceEnds = now + grace;
		return HoldStep_Hold;
	}
	if (now >= hold.graceEnds)
	{
		return HoldStep_Stopped;
	}
	hold.phase = Hold_Grace;
	return HoldStep_Hold;
}

/** Seconds the respawn waited up to `now` (0.0 before TF2's respawn time). */
float Hold_Waited(ReviveHold hold, float now)
{
	if (hold.due && now > hold.seen)
	{
		return hold.waited + now - hold.seen;
	}
	return hold.waited;
}

/**
 * Is `value` the map's own respawn time of a player (trigger_player_respawn_override)?
 * TF2 then publishes death time plus that value as the next respawn, which no
 * other field near it matches by chance.
 */
bool Hold_IsOverride(float value, float deathTime, float nextSpawn)
{
	return value > 0.0 && value <= 600.0 && nextSpawn > 0.0 && FloatAbs(deathTime + value - nextSpawn) < 0.05;
}

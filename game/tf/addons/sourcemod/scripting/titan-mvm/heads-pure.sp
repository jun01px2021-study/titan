// titan-mvm: the rules of the robot heads (#883): which head a robot leaves, how often, how it
// looks, who reaches it and how it fades. Pure functions (tests/test-titan-mvm-heads.sp).

#define HEADS_ROBOT 0
#define HEADS_GIANT 1
#define HEADS_BOSS 2
#define HEADS_BUSTER 3
#define HEADS_SIZES 4

#define HEADS_REACH 48.0        // how far to the side a defender picks a head up
#define HEADS_REACH_DOWN 24.0   // ... below their feet
#define HEADS_REACH_UP 96.0     // ... and above them
#define HEADS_FADE_SECONDS 4.0  // the last seconds of a head on the ground
#define HEADS_GIANT_SCALE 1.75  // a giant whose class has no giant head gib
#define HEADS_BUSTER_SCALE 0.3  // the Buster's head is a small Buster

stock int Heads_Size(bool buster, bool boss, bool giant)
{
	if (buster)
	{
		return HEADS_BUSTER;
	}
	if (boss)
	{
		return HEADS_BOSS;
	}
	return giant ? HEADS_GIANT : HEADS_ROBOT;
}

/** Heads per 1,000 destroyed robots of this size, at charge tier 0..3 (charge.sp) and `scale` percent. */
stock int Heads_Chance(int size, int tier, int scale)
{
	static const int base[HEADS_SIZES] = { 60, 400, 1000, 250 };
	static const int second[4] = { 0, 200, 700, 1000 };
	if (size < 0 || size >= HEADS_SIZES || scale <= 0)
	{
		return 0;
	}
	int first = base[size];
	int extra = tier >= 0 && tier < sizeof(second) ? second[tier] : 0;
	int chance = first + ((1000 - first) * extra + 500) / 1000;
	chance = chance * scale / 100;
	return chance > 1000 ? 1000 : chance;
}

/** The size as `items.head.keep` names it. */
stock void Heads_SizeId(int size, char[] out, int maxlen)
{
	switch (size)
	{
		case HEADS_GIANT: strcopy(out, maxlen, "giant");
		case HEADS_BOSS: strcopy(out, maxlen, "boss");
		case HEADS_BUSTER: strcopy(out, maxlen, "buster");
		default: strcopy(out, maxlen, "robot");
	}
}

/**
 * The model of a head and how big it is drawn. `class` is TFClassType 1..9 (anything else is a
 * Soldier). TF2 has no head gib for the Engineer robot and the Sentry Buster: the Engineer gets
 * the worker robot's, the Buster a small copy of itself.
 */
stock float Heads_Model(int class, int size, char[] out, int maxlen)
{
	static const char names[][] = { "", "scout", "sniper", "soldier", "demo", "medic", "heavy", "pyro", "spy", "" };
	static const bool hasGiant[] = { false, true, false, true, true, false, true, true, false, false };
	if (size == HEADS_BUSTER)
	{
		strcopy(out, maxlen, "models/bots/demo/bot_sentry_buster.mdl");
		return HEADS_BUSTER_SCALE;
	}
	if (class < 1 || class > 9)
	{
		class = 3;
	}
	bool big = size == HEADS_GIANT || size == HEADS_BOSS;
	if (big && hasGiant[class])
	{
		FormatEx(out, maxlen, "models/bots/gibs/%sbot_gib_boss_head.mdl", names[class]);
		return 1.0;
	}
	if (class == 9)
	{
		strcopy(out, maxlen, "models/bots/bot_worker/bot_worker_head_gib.mdl");
	}
	else
	{
		FormatEx(out, maxlen, "models/bots/gibs/%sbot_gib_head.mdl", names[class]);
	}
	return big ? HEADS_GIANT_SCALE : 1.0;
}

/** Robots are BLU: skin 1 of every head gib. The Buster model has one skin. */
stock int Heads_Skin(int size)
{
	return size == HEADS_BUSTER ? 0 : 1;
}

/** A defender standing at `feet` walks over the head at `head`. */
stock bool Heads_InReach(const float feet[3], const float head[3])
{
	float x = head[0] - feet[0], y = head[1] - feet[1], z = head[2] - feet[2];
	return x * x + y * y <= HEADS_REACH * HEADS_REACH && z >= -HEADS_REACH_DOWN && z <= HEADS_REACH_UP;
}

/** Opacity 0..255 with `left` seconds to go. */
stock int Heads_Alpha(float left)
{
	if (left >= HEADS_FADE_SECONDS)
	{
		return 255;
	}
	return left <= 0.0 ? 0 : RoundToFloor(255.0 * left / HEADS_FADE_SECONDS);
}

// titan-legends: the pure rules of the Legend Eggs (#1075, no game state):
// what a legend reports by where it came from, the egg cooldown and the order
// of the egg refusals. Included by titan-legends.sp before globals.sp, and by
// tests/test-titan-legends-egg.sp. Needs <sourcemod> and <titan/legends>
// (the TitanLegendsEgg results) first.

/** Where a legend came from (g_iBossOrigin of its slot, set at every promote, #1080). */
#define LEGENDS_ORIGIN_POOL 0 /* the wave or the neutral cadence: the fight hits the shared pool */
#define LEGENDS_ORIGIN_TEST 1 /* sm_spawnlegend test: nothing is reported */
#define LEGENDS_ORIGIN_EGG  2 /* a Legend Egg, any time (#1974): for fun, so no pool and no loot; its contract counts */
#define LEGENDS_ORIGIN_STAFF 3 /* sm_spawnlegend: the fight hits the shared pool, its contract does not count (#1715) */

/** Legend slots of the roster (Legend I … VII). */
#define LEGENDS_EGG_SLOTS 7

/** The fight of a legend from `origin` hits the shared pool: hit counters, `legend.killed`, `legend.wave.lost`, the kill's Law code. */
bool Legends_OriginReportsPool(int origin)
{
	return origin == LEGENDS_ORIGIN_POOL || origin == LEGENDS_ORIGIN_STAFF;
}

/**
 * A legend from `origin` drops robot loot (`legend.loot`, under the API's per-life and daily limits). One
 * from an egg never does (#1974): eggs are sold, and nothing sold gives a random item (#1770).
 */
bool Legends_OriginReportsLoot(int origin)
{
	return origin == LEGENDS_ORIGIN_POOL || origin == LEGENDS_ORIGIN_STAFF;
}

/** A legend from `origin` takes the place of the wave's legend: one of them at a time. */
bool Legends_OriginIsWave(int origin)
{
	return origin == LEGENDS_ORIGIN_POOL || origin == LEGENDS_ORIGIN_STAFF;
}

/** Helping to destroy a legend from `origin` counts for its contract (#1715): never one staff spawned. */
bool Legends_OriginCountsContract(int origin)
{
	return origin == LEGENDS_ORIGIN_POOL || origin == LEGENDS_ORIGIN_EGG;
}

/**
 * The userid admin.sp keeps marked after a legend from `origin` with `userid`
 * is promoted (0 = none). A pool legend clears the mark: a bot keeps its userid
 * (MvM reuses its robots, AOT respawns them), so an old egg or test mark must
 * not stick to its next, wave legend (#1075). Since #1080 each legend's slot
 * keeps its origin (g_iBossOrigin), set at every promote and reset when it
 * leaves, so the plugin no longer needs a mark; the rule stays for the tests.
 */
stock int Legends_MarkUserId(int userid, int origin)
{
	return origin == LEGENDS_ORIGIN_POOL ? 0 : userid;
}

/** Where the legend with `bossUserId` came from, given the mark (0 = no legend, no mark). */
stock int Legends_MarkedOrigin(int bossUserId, int markUserId, int markOrigin)
{
	if (bossUserId != 0 && markUserId != 0 && markUserId == bossUserId)
	{
		return markOrigin;
	}
	return LEGENDS_ORIGIN_POOL;
}

/** A Legend Egg slot the roster can have (1-7). */
bool Legends_EggSlotValid(int slot)
{
	return slot >= 1 && slot <= LEGENDS_EGG_SLOTS;
}

/**
 * A legend of the API's answer can hatch (#1974): a slot of the roster, a class and health for its robot.
 * Whether it is awake, asleep or beaten does not matter.
 */
bool Legends_EggRowUsable(int slot, int classType, int robotHealth, int maxHealth)
{
	return Legends_EggSlotValid(slot) && classType != 0 && robotHealth > 0 && maxHealth > 0;
}

/**
 * Whole seconds left of a player's egg cooldown at `now` (#1080: per player); 0 when none.
 * `lastHatch` < 0: no egg hatched yet. `cooldown` <= 0: no cooldown.
 */
int Legends_EggCooldownLeft(float now, float lastHatch, float cooldown)
{
	if (lastHatch < 0.0 || cooldown <= 0.0)
	{
		return 0;
	}
	float left = lastHatch + cooldown - now;
	return left > 0.0 ? RoundToCeil(left) : 0;
}

/** Map prefixes where an egg never hatches (titan_legends_egg_blocked_maps' default, #1125). */
#define LEGENDS_EGG_BLOCKED_MAPS "gg_ dr_ deathrun_ vsh_ ff2_ tf2ware warioware mg_ minigame tfdb_ ph_ jb_ slender_ szf_ zf_ boss_ trade_ jump_ surf_ bhop_ mge_"

/**
 * The map starts with one of the space-separated `prefixes` (any case). `map` is
 * the display name (GetMapDisplayName: a workshop map without its folder).
 */
bool Legends_EggMapBlocked(const char[] map, const char[] prefixes)
{
	char list[32][32];
	int count = ExplodeString(prefixes, " ", list, sizeof(list), sizeof(list[]));
	for (int i = 0; i < count; i++)
	{
		TrimString(list[i]);
		int length = strlen(list[i]);
		if (length > 0 && strncmp(map, list[i], length, false) == 0)
		{
			return true;
		}
	}
	return false;
}

/**
 * A normal (not MvM or Attack on Teufort) server's game mode lets an egg hatch
 * (#1125). Fails closed: titan-modes must run and have detected a mode
 * (`modeId`, "gungame") that is in `allowed` (titan_legends_normal_modes,
 * space separated, any case). Without titan-modes or before it detects the
 * map's mode the egg is refused, so a Gun Game or minigame map can never slip
 * through as "no mode".
 */
bool Legends_EggModeAllowed(bool modesRunning, const char[] modeId, const char[] allowed)
{
	if (!modesRunning || modeId[0] == '\0')
	{
		return false;
	}
	char ids[16][64];
	int count = ExplodeString(allowed, " ", ids, sizeof(ids), sizeof(ids[]));
	for (int i = 0; i < count; i++)
	{
		TrimString(ids[i]);
		if (ids[i][0] != '\0' && StrEqual(ids[i], modeId, false))
		{
			return true;
		}
	}
	return false;
}

/** What the egg rules look at (egg.sp fills it from the server). */
enum struct LegendEggGate
{
	/** titan_legends_eggs is on. */
	bool enabled;
	/** This map's game mode has no legends (#1125: Legends_EggModeAllowed, Legends_EggMapBlocked). */
	bool wrongMode;
	/** This map's story has its own boss (#1155, Legends_StoryMap): no egg legend, on any server. */
	bool storyMap;
	/** tf2attributes runs and the player is alive. */
	bool ready;
	/** The cap of legends out at once (titan_legends_max_active) is reached, bots coming included (#1080). */
	bool capReached;
	/** Seconds left of this player's egg cooldown. */
	int cooldownLeft;
	/** The legend of the slot is known here (egg-roster.sp), awake or not (#1974). */
	bool legendFound;
	/** MvM or Attack on Teufort: a robot becomes the legend. */
	bool robotServer;
	/** Robot servers: a wave (or an Attack on Teufort round) runs and a robot can be promoted. */
	bool hasRobot;
	/** The aim point is a place the legend fits (and on a normal server the map has a nav mesh). */
	bool hasPlace;
}

/**
 * The egg's result for this state, in the order players see the refusals:
 * eggs off, a story-boss map (#1155), a game mode without legends (#1125), not ready, the cap of
 * legends out, the cooldown, the legend, the wave, the place. Every refusal
 * leaves the egg unspent.
 */
TitanLegendsEgg Legends_EggRefusal(const LegendEggGate gate)
{
	if (!gate.enabled)
	{
		return TitanLegendsEgg_ModeOff;
	}
	if (gate.storyMap)
	{
		return TitanLegendsEgg_StoryMap;
	}
	if (gate.wrongMode)
	{
		return TitanLegendsEgg_WrongMode;
	}
	if (!gate.ready)
	{
		return TitanLegendsEgg_NotLoaded;
	}
	if (gate.capReached)
	{
		return TitanLegendsEgg_AlreadyAlive;
	}
	if (gate.cooldownLeft > 0)
	{
		return TitanLegendsEgg_Cooldown;
	}
	if (!gate.legendFound)
	{
		return TitanLegendsEgg_UnknownLegend;
	}
	if (gate.robotServer && !gate.hasRobot)
	{
		return TitanLegendsEgg_NoWave;
	}
	if (!gate.hasPlace)
	{
		return TitanLegendsEgg_BadPlace;
	}
	return TitanLegendsEgg_Ok;
}

/** Short name of a result for the server log ("ok", "already_alive", …). */
void Legends_EggResultName(TitanLegendsEgg result, char[] out, int maxlen)
{
	switch (result)
	{
		case TitanLegendsEgg_Ok: strcopy(out, maxlen, "ok");
		case TitanLegendsEgg_AlreadyAlive: strcopy(out, maxlen, "already_alive");
		case TitanLegendsEgg_Cooldown: strcopy(out, maxlen, "cooldown");
		case TitanLegendsEgg_BadPlace: strcopy(out, maxlen, "bad_place");
		case TitanLegendsEgg_NotLoaded: strcopy(out, maxlen, "not_loaded");
		case TitanLegendsEgg_UnknownLegend: strcopy(out, maxlen, "unknown_legend");
		case TitanLegendsEgg_ModeOff: strcopy(out, maxlen, "mode_off");
		case TitanLegendsEgg_NoWave: strcopy(out, maxlen, "no_wave");
		case TitanLegendsEgg_WrongMode: strcopy(out, maxlen, "wrong_mode");
		case TitanLegendsEgg_StoryMap: strcopy(out, maxlen, "story_map");
		default: strcopy(out, maxlen, "unknown");
	}
}

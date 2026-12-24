// titan-economy interface (docs/game/ARCHITECTURE.md §10.3). FROZEN: implemented
// by titan-economy; used optionally by titan-supply and
// titan-seasonal. The SERVER computes every real value (§1.7): these natives
// only add base amounts to counters and return display estimates.
#if defined _titan_economy_included
 #endinput
#endif
#define _titan_economy_included

/**
 * Add `baseMilliXp` (base XP × 1000) to the `xp:<reason>` counter. `reason` must be
 * a registered XP reason (contract `defineXpReason`). Returns a DISPLAY-ONLY
 * estimate of the boosted amount (milli-XP) from the bootstrap `boosts` section.
 */
native int TitanEconomy_AwardXP(int client, int baseMilliXp, const char[] reason);

/**
 * Lifetime level: the level of all XP ever earned (snapshot
 * `profile.rebirth.lifetimeLevel`, raised by live XP). Use it for unlocks and
 * every other level gate. Without a rebirth it is the shown level.
 */
native int TitanEconomy_GetLevel(int client);

/**
 * Shown level, counted since the last rebirth (snapshot `profile.level`).
 * Display only: write it with TitanLevel_Format (include/titan/level.inc).
 */
native int TitanEconomy_GetShownLevel(int client);

/** Rebirths so far (snapshot `profile.rebirth.count`, 0 = none). */
native int TitanEconomy_GetRebirths(int client);

/** Display-only XP multiplier currently in force for the client. */
native float TitanEconomy_GetMultiplier(int client);

/** Fired from the server's `economy.levelUp` notice. `newLevel` is the shown level. */
forward void TitanEconomy_OnLevelUp(int client, int newLevel);

/**
 * `client` earned XP in play: a kill, a round, a wave or TitanEconomy_AwardXP.
 * `milliXp` is the display estimate with their boosts (XP x 1000), always above
 * 0. XP from packs, gifts, quests, time played and staff comes from the server
 * and is not told here.
 */
forward void TitanEconomy_OnXpEarned(int client, int milliXp);

public SharedPlugin __pl_titan_economy = { name = "titan-economy", file = "titan-economy.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_economy_SetNTVOptional()
{
	MarkNativeAsOptional("TitanEconomy_AwardXP");
	MarkNativeAsOptional("TitanEconomy_GetLevel");
	MarkNativeAsOptional("TitanEconomy_GetShownLevel");
	MarkNativeAsOptional("TitanEconomy_GetRebirths");
	MarkNativeAsOptional("TitanEconomy_GetMultiplier");
}
#endif

// Natives of titan-legends (Defeat the 7 Legends, docs/game/LEGENDS.md).
// The Legend Eggs of titan-consumables (titantf/titan#1075) hatch a legend of
// the roster by slot (1-7) where the player aims, through the same spawn path
// as the admin command sm_spawnlegend. An egg legend never touches the shared
// pool (no hit counters, no kill, no wave lost) but its robot loot and the
// loot's anti-farm limits apply. Optional dependency: include with
// REQUIRE_PLUGIN undefined and guard calls with
// GetFeatureStatus(FeatureType_Native, "TitanLegends_SpawnFromEgg").
#if defined _titan_legends_included
 #endinput
#endif
#define _titan_legends_included

#define TITAN_LEGENDS_LIBRARY "titan-legends"

/** Why an egg hatched or not. Every refusal leaves the egg unspent. */
enum TitanLegendsEgg
{
	TitanLegendsEgg_Ok = 0,
	/** The server's cap of legends out at once is reached, bots coming included (titan_legends_max_active, #1080). */
	TitanLegendsEgg_AlreadyAlive,
	/** This player's egg cooldown runs (titan_legends_egg_cooldown, per player since #1080). */
	TitanLegendsEgg_Cooldown,
	/** Nowhere to hatch: no aim point, no room for a giant, or a map without a nav mesh. */
	TitanLegendsEgg_BadPlace,
	/** The legends are not ready here: no tf2attributes, or the player is dead. */
	TitanLegendsEgg_NotLoaded,
	/** This server does not know the legend of that slot yet: the API never sent it and there is no saved copy (#1974). */
	TitanLegendsEgg_UnknownLegend,
	/** Eggs are off on this server (titan_legends_eggs 0). */
	TitanLegendsEgg_ModeOff,
	/** MvM or Attack on Teufort outside a wave: no robot to become the legend. */
	TitanLegendsEgg_NoWave,
	/**
	 * This map's game mode has no legends (#1125): Gun Game, minigames, Deathrun,
	 * FF2, VSH, TF2Ware and every mode not in titan_legends_normal_modes, or a
	 * map in titan_legends_egg_blocked_maps. Added last, so the values above stay.
	 */
	TitanLegendsEgg_WrongMode,
	/**
	 * This map's story has its own boss (#1155): a Machine Attacks map
	 * (titan_legends_story_maps), where no legend may stand in for the Titan
	 * Robot. Added last, so the values above stay.
	 */
	TitanLegendsEgg_StoryMap
};

/**
 * Would an egg of legend `slot` (1-7) hatch for `client` now? Checks every
 * rule without spawning anything; titan-consumables asks before it spends.
 * `seconds`: the cooldown left (TitanLegendsEgg_Cooldown).
 */
native TitanLegendsEgg TitanLegends_CanSpawnFromEgg(int client, int slot, int &seconds);

/**
 * Hatch legend `slot` (1-7) for `client`: on MvM and Attack on Teufort the
 * nearest robot becomes the giant legend where the player aims; on a normal
 * server a bot joins and becomes the neutral legend there. `name` gets the
 * legend's title ("Legend I · Name"). Ok starts the server's cooldown. On a
 * normal server the bot can still fail to join: TitanLegends_OnEggFailed.
 */
native TitanLegendsEgg TitanLegends_SpawnFromEgg(int client, int slot, char[] name, int maxlen, int &seconds);

/**
 * The legend of an egg that returned Ok never came (its bot did not join or
 * spawn): the egg should be given back. `userid` is the egg user's.
 */
forward void TitanLegends_OnEggFailed(int userid, int slot);

/**
 * `client` is the bot of a neutral legend on a normal server (#1178): out,
 * coming, or killed a moment ago. Its team flips with the fight, so a kill
 * between it and a player of its current team is not a teamkill; team based
 * stats count it as everyone's enemy. Also true for a guest robot (#1589). Guard with
 * GetFeatureStatus(FeatureType_Native, "TitanLegends_IsNeutral").
 */
native bool TitanLegends_IsNeutral(int client);

/**
 * Bring a guest robot to a normal server (#1589): a bot of `classType` (1-9)
 * joins and is neutral like a neutral legend: both teams can hurt it, it hunts
 * both, it stays out of the objective. `tag` comes back in
 * TitanLegends_OnGuestSpawned. False with the `reason` when none can come now:
 * a legend is out or coming, the map, round or mode does not allow it.
 */
native bool TitanLegends_AddGuest(int classType, int tag, char[] reason, int maxlen);

/** Send a guest robot away; `why` is for the server log. False when `client` is not one. */
native bool TitanLegends_RemoveGuest(int client, const char[] why);

/** Guest robots on this server now, the ones on their way in or out included. */
native int TitanLegends_GuestCount();

/**
 * TitanLegends_AddGuest would work now: no legend is out or coming, and the map,
 * round and mode allow bots. False with the `reason` (for the log). Does not
 * look at the free slots.
 */
native bool TitanLegends_CanAddGuest(char[] reason, int maxlen);

/**
 * For a plugin that adds plain bots of its own (titan-consumables' Bot Spawner):
 * true holds the bot quota at the bots that are here, so TF2 neither kicks nor
 * adds one; call it again after a bot joined or left. false lets go: the quota
 * goes back once no legend or guest bot needs it either. The hold also ends when
 * the map ends. Returns whether the quota is held now.
 */
native bool TitanLegends_HoldBotQuota(bool hold);

/**
 * A guest robot spawned near an objective as a plain robot of its class: the
 * plugin that asked for it (`tag`) makes it what it is. It leaves when it dies,
 * at the round end, when a legend comes, or with TitanLegends_RemoveGuest.
 */
forward void TitanLegends_OnGuestSpawned(int client, int tag);

/** Powers of a legend (TitanLegends_GetLegend), in the order of titan-legends' LegendPower_*. */
enum TitanLegendsPower
{
	TitanLegendsPower_None = 0,
	TitanLegendsPower_SentryNest,
	TitanLegendsPower_RocketJump,
	TitanLegendsPower_Larper,
	TitanLegendsPower_ArrowVolley,
	TitanLegendsPower_RevengeCrits,
	TitanLegendsPower_Cloak,
	TitanLegendsPower_Kritzkrieg,
	TitanLegendsPower_Brawl,
	TitanLegendsPower_Mimic
};

/**
 * This is a normal server whose map and game mode have legends, by the rules
 * of the Legend Eggs (#1125, #1155). False on robot servers, story maps, boss
 * modes, minigames, and while no mode is detected. For the items that turn a
 * player into a boss (#1229).
 */
native bool TitanLegends_NormalModeHere();

/**
 * The awake legend of `slot` (1-7) that can fight now: its title
 * ("Legend I · Name"), class (1-9), power and robot model. False while that
 * legend sleeps or is beaten, or the legends are not loaded.
 */
native bool TitanLegends_GetLegend(int slot, char[] title, int maxlen, int &classType, TitanLegendsPower &power, char[] model, int modelLen);

/**
 * Give a living player the weapons and cosmetics of legend `slot` (1-7) in
 * place of their own (#1229). The player must already be the legend's class.
 * They stay a player: no legend fight starts and no pool or loot is touched.
 * TF2_RegeneratePlayer gives them their own items back.
 */
native bool TitanLegends_DressPlayer(int client, int slot);

/**
 * Leave a living player with a melee weapon only, without cosmetics (#1229):
 * the weapon `defindex`, or their own melee weapon for 0.
 */
native bool TitanLegends_ArmPlayer(int client, int defindex);

/**
 * Make a living player neutral, like the neutral legend (#1904): both teams
 * hurt them and they hurt both teams' players and buildings, but nobody in a
 * spawn room or from inside one. They capture nothing, stand on no team's side
 * of the scoreboard and have the boss health bar, full at `maxHealth`. Their
 * real team stays. `maxHealth` 0 ends it. One player at a time; false when
 * another player is neutral, the player is dead or this is a robot server. The
 * caller ends it on death, round end and unload; a disconnect ends it too.
 */
native bool TitanLegends_SetNeutralPlayer(int client, int maxHealth);

public SharedPlugin __pl_titan_legends =
{
	name = TITAN_LEGENDS_LIBRARY,
	file = "titan-legends.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_legends_SetNTVOptional()
{
	MarkNativeAsOptional("TitanLegends_CanSpawnFromEgg");
	MarkNativeAsOptional("TitanLegends_SpawnFromEgg");
	MarkNativeAsOptional("TitanLegends_IsNeutral");
	MarkNativeAsOptional("TitanLegends_AddGuest");
	MarkNativeAsOptional("TitanLegends_RemoveGuest");
	MarkNativeAsOptional("TitanLegends_GuestCount");
	MarkNativeAsOptional("TitanLegends_CanAddGuest");
	MarkNativeAsOptional("TitanLegends_HoldBotQuota");
	MarkNativeAsOptional("TitanLegends_NormalModeHere");
	MarkNativeAsOptional("TitanLegends_GetLegend");
	MarkNativeAsOptional("TitanLegends_DressPlayer");
	MarkNativeAsOptional("TitanLegends_ArmPlayer");
	MarkNativeAsOptional("TitanLegends_SetNeutralPlayer");
}
#endif

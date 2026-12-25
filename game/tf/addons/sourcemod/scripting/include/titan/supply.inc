// Natives of titan-supply (docs/game/ARCHITECTURE.md §10.1 "titan-supply").
// Consumables batch 3 of titan-consumables (titantf/titan#935): the Medal
// Shower drops ordinary floor XP badges, each an ordinary `economy.loot` under
// the normal hourly caps, and the Piñata spills a fixed total the server
// counts. The Cash Magnet (titantf/titan#269) pulls floor loot to its user, the
// Loot Radar (#281) shows them all loot, and the Royal Delivery (#285) calls in
// an ordinary supply drop.
// Optional dependency: include with REQUIRE_PLUGIN undefined and guard
// calls with
// GetFeatureStatus(FeatureType_Native, "TitanSupply_DropXpBadges").
#if defined _titan_supply_included
 #endinput
#endif
#define _titan_supply_included

#define TITAN_SUPPLY_LIBRARY "titan-supply"

/**
 * Launch `count` floor XP badges from `pos` (source `drop`), like a death
 * drop. Anyone can grab them. False when no round is running or there is no
 * room for one more entity (some may still be missing when room runs out).
 */
native bool TitanSupply_DropXpBadges(const float pos[3], int count);

/**
 * Let one duck fall from `pos` straight down, for 30 seconds. It is a floor XP
 * badge (source `drop`) with another model: the same pickup, the same XP from
 * the site and the same hourly limit. False when no round is running, there is no
 * room for one more entity or it fell out of the map.
 */
native bool TitanSupply_DropDuck(const float pos[3]);

/**
 * Spill the loot of a Piñata from `pos`: always 8 gems, 6 XP badges of 200 XP
 * and 3 gold bars (source `pinata`). False when no round is running or there is
 * no room for one more entity.
 */
native bool TitanSupply_SpillChestLoot(const float pos[3]);

/**
 * Throw `count` crumpkins (crit candy pickups, any time of year) around `pos`,
 * like sm_spawncrumpkins: the Crumpkin Patch of titan-consumables (#891).
 * Returns how many were thrown: 0 when no round is running or there is no room
 * for one more entity.
 */
native int TitanSupply_SpawnCrumpkins(const float pos[3], int count);

/**
 * Move the floor loot a player can see within `radius` up to `step` units
 * toward them (call it on a short repeating timer). Only pickups they could
 * grab by walking over them: gems, XP badges, XP vials, gold and crumpkins.
 * Each one is still collected by its own touch and reported once as
 * `economy.loot`. Returns how many moved.
 */
native int TitanSupply_PullLoot(int client, float radius, float step);

/**
 * For `seconds` this player alone sees every loot of titan-supply on the map
 * glow through walls, at any distance; 0.0 or less switches it off. It ends by
 * itself with the round. False when the player is not alive in a running round.
 */
native bool TitanSupply_RevealLoot(int client, float seconds);

/**
 * True when TitanSupply_CallDrop can drop a supply drop now: a running round in
 * a mode that has them, none on the map and room for its entities.
 */
native bool TitanSupply_DropReady();

/**
 * Drop an ordinary supply drop at `spot` (a point on the ground under open sky),
 * announced and with the normal loot. False when none can come now.
 */
native bool TitanSupply_CallDrop(const float spot[3]);

public SharedPlugin __pl_titan_supply =
{
	name = TITAN_SUPPLY_LIBRARY,
	file = "titan-supply.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_supply_SetNTVOptional()
{
	MarkNativeAsOptional("TitanSupply_PullLoot");
	MarkNativeAsOptional("TitanSupply_RevealLoot");
	MarkNativeAsOptional("TitanSupply_DropReady");
	MarkNativeAsOptional("TitanSupply_CallDrop");
	MarkNativeAsOptional("TitanSupply_DropXpBadges");
	MarkNativeAsOptional("TitanSupply_DropDuck");
	MarkNativeAsOptional("TitanSupply_SpillChestLoot");
	MarkNativeAsOptional("TitanSupply_SpawnCrumpkins");
}
#endif

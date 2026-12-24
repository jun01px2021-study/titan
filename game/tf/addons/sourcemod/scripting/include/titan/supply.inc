// Natives of titan-supply (docs/game/ARCHITECTURE.md §10.1 "titan-supply").
// Consumables batch 3 of titan-consumables (titantf/titan#935): the Medal
// Shower drops ordinary floor XP badges and the Piñata spills the loot of a
// landed supply chest. Every pickup is an ordinary `economy.loot` under the
// normal hourly caps. Optional dependency: include with REQUIRE_PLUGIN
// undefined and guard calls with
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
 * Spill the loot of a landed supply chest from `pos` (gems, gold, XP badges,
 * crumpkins at Halloween); its gems report source `pinata` and never give
 * Lucky Coins. False when no round is running or there is no room for one more
 * entity.
 */
native bool TitanSupply_SpillChestLoot(const float pos[3]);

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
	MarkNativeAsOptional("TitanSupply_DropXpBadges");
	MarkNativeAsOptional("TitanSupply_SpillChestLoot");
}
#endif

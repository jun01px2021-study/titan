// The farm part of reads.ts: the own farm, the world, guild land and robot raids.

/** Loads in game, with the player's own data. */
export const FARM_READS: readonly string[] = [
	"GET /api/farm",
	"GET /api/farm/defence/leaderboard",
	"GET /api/farm/friends",
	"GET /api/farm/guild-land",
	"GET /api/farm/guild-land/mine",
	"GET /api/farm/raids",
	"GET /api/farm/world",
	"GET /api/farm/world/:steamId",
];

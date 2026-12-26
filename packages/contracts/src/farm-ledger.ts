// The wallet history sentences of Titan Farm (#2056), spread into
// LEDGER_REASONS (./ledger.ts). No imports: client components read them from
// there.
export const FARM_LEDGER_REASONS = {
	"farm.building_buy": { group: "shop", text: "Bought a farm building" },
	"farm.defence": { group: "rewards", text: "Farm defence goal" },
	"farm.guild_harvest": { group: "rewards", text: "Guild land harvest" },
	"farm.guild_plot_buy": { group: "shop", text: "Bought guild land" },
	"farm.guild_upkeep": { group: "shop", text: "Paid guild land upkeep" },
	"farm.harvest": { group: "rewards", text: "Farm harvest" },
	"farm.idle": { group: "rewards", text: "Farm idle pay" },
	"farm.land_buy": { group: "shop", text: "Bought farm land" },
	"farm.perks": { group: "shop", text: "Bought farm perks" },
	"farm.raid": { group: "rewards", text: "Held a robot raid" },
	"farm.seed_buy": { group: "shop", text: "Bought farm seeds" },
	"farm.soil_buy": { group: "shop", text: "Bought farm soil" },
} as const;

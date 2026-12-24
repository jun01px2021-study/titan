// The wallet history sentences of rewards the site pays outside a game event,
// spread into LEDGER_REASONS (./ledger.ts). No imports: client components read
// them from there.
export const SITE_REWARD_LEDGER_REASONS = {
	"site:contracts.campaignFeeReturn": {
		group: "rewards",
		text: "Contract drop fee returned",
	},
	"site:groupquests.completed": {
		group: "rewards",
		text: "Group contract completed",
	},
	"site:levelUp": { group: "rewards", text: "Level up reward" },
	"site:loot:pinata": {
		group: "rewards",
		text: "Piñata pieces nobody picked up",
	},
	"site:partner.xp": { group: "rewards", text: "XP from a partner server" },
} as const;

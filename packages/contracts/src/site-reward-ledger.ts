// The wallet history sentences of rewards the site pays outside a game event,
// and of contract entry fees (#214, taken in game or on the site),
// spread into LEDGER_REASONS (./ledger.ts). No imports: client components read
// them from there.
export const SITE_REWARD_LEDGER_REASONS = {
	"game:contracts.entryFee": {
		group: "rewards",
		text: "Contract entry fee",
	},
	"game:contracts.entryFeeReturn": {
		group: "rewards",
		refund: true,
		text: "Contract entry fee returned",
	},
	"guild.levelReward": { group: "rewards", text: "Guild level reward" },
	"site:contracts.campaignFeeReturn": {
		group: "rewards",
		text: "Contract drop fee returned",
	},
	"site:contracts.entryFee": {
		group: "rewards",
		text: "Contract entry fee",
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
	"tournament.reward": { group: "rewards", text: "Tournament reward" },
} as const;

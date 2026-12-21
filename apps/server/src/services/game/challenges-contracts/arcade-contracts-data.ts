// Side contracts played in the arcade (titantf/titan#989): their tasks use the
// arcade Titan Law codes the website counts from skill-game play
// (@hype/contracts/arcade-tasks: Titan Farm harvests, Fort Fortune landmarks,
// floors of The Climb; never luck or gambling games). Seeded once through the
// side contract seed (./side-contracts-seed.ts) by the `seed-arcade-contracts`
// job, after `law-ensure-mode-modules` made the codes' law_modules rows; staff
// edit them in the admin console afterwards. Rewards match the starter side
// contracts (./side-contracts-data.ts).
import type { SideContractSeed } from "./side-contracts-data";

/** `data_migrations` marker of the arcade contract seed. */
export const ARCADE_SEED_MIGRATION_ID = "side-contracts-arcade";

export const ARCADE_SIDE_CONTRACTS: readonly SideContractSeed[] = [
	{
		description: "The crops won't pick themselves.",
		level: 1,
		name: "Harvest Time",
		rewards: { credits: 2, xp: 600 },
		tasks: [
			{
				description: "Harvest 10 crops in Titan Farm",
				goal: 10,
				module: "arcade_harvest",
			},
		],
	},
	{
		description: "Build, then climb as high as you can.",
		level: 2,
		name: "Build and Climb",
		rewards: { credits: 3, xp: 800 },
		tasks: [
			{
				description: "Finish a landmark in Fort Fortune",
				goal: 1,
				module: "arcade_landmark",
			},
			{
				description: "Reach floor 10 in one run of The Climb",
				goal: 10,
				module: "arcade_climb_reach",
			},
		],
	},
];

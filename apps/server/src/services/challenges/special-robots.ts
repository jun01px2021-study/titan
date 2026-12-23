// The special robots of MvM and of the normal servers they visit (#1461,
// #1589): what titan-mvm reports when one is destroyed. Their campaign is in
// ./title-packs.ts, their single contracts in job-pool/special-robot-jobs.ts
// (#1715).

export interface SpecialRobot {
	/** The kind's colour, as the game draws it. */
	color: string;
	/** Destroyed or assisted in destroying one (titan-mvm/charge.sp). */
	module: string;
	name: string;
}

export const OVERCLOCKED = {
	color: "#5E98D9",
	module: "destroy_overclocked",
	name: "Overclocked",
} as const satisfies SpecialRobot;

export const AUSTRALIUM = {
	color: "#FFD700",
	module: "destroy_australium",
	name: "Australium",
} as const satisfies SpecialRobot;

export const CURSED = {
	color: "#8650AC",
	module: "destroy_cursed",
	name: "Cursed",
} as const satisfies SpecialRobot;

export const SPECIAL_ROBOT_MODULES: readonly string[] = [
	OVERCLOCKED.module,
	AUSTRALIUM.module,
	CURSED.module,
];

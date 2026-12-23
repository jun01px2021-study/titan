// The weapons that were banned on Machine Attacks maps when the website took
// the list over (#1706), and why. Bans of later versions have their reason in
// the version (./bans.ts).

export interface BaseBan {
	/** As players read it in game. */
	reason: string;
	/** The report or issue behind the ban. */
	source: string;
}

/** By the item id of the weapon. */
export const BASE_BANS: Readonly<Record<string, BaseBan>> = {
	"441": {
		reason:
			"Players used its upgrades to crash other players' games on purpose.",
		source: "https://github.com/titantf/Issue-Tracking/issues/41",
	},
	"526": {
		reason:
			"Banned on the old Machine Attacks servers together with the Heatmaker. No crash report is on file, so it stays banned until it is tested.",
		source: "https://github.com/titantf/titan/issues/1201",
	},
	"752": {
		reason:
			"With max firing speed and extra bullets per shot, its Focus fires so many shots that everyone else on the server crashes.",
		source: "https://github.com/titantf/Issue-Tracking/issues/85",
	},
	"30665": {
		reason:
			"It is a reskin of the Machina and can crash the server the same way on Machine Attacks maps.",
		source: "https://github.com/titantf/titan/issues/1674",
	},
};

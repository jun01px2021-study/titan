// Strange Parts of the weapons in a TF2 loadout (#1911): what a Strange weapon
// counts besides its kills on players, with TF2's own numbers and words. TF2
// takes every part here on any Strange weapon. Only parts Titan's servers
// count are listed; the counting is in the titan-tf2loadout plugin.
//
// No zod and no other imports here: client components read this file.

export interface StrangePart {
	/** What the game's item panel and Steam call it. */
	name: string;
	/** TF2's number of what the part counts (kill_eater_score_types). */
	type: number;
}

export const ROBOTS_DESTROYED = 39;

/** By name, the way a list shows them. */
export const STRANGE_PARTS: readonly StrangePart[] = [
	{ name: "Airborne Enemy Kills", type: 22 },
	{ name: "Allied Healing Done", type: 84 },
	{ name: "Buildings Destroyed", type: 19 },
	{ name: "Burning Player Kills", type: 79 },
	{ name: "Cloaked Spies Killed", type: 37 },
	{ name: "Critical Kills", type: 33 },
	{ name: "Damage Dealt", type: 82 },
	{ name: "Defender Kills", type: 47 },
	{ name: "Demomen Killed", type: 13 },
	{ name: "Dominations", type: 28 },
	{ name: "Engineers Killed", type: 17 },
	{ name: "Full Health Kills", type: 88 },
	{ name: "Giant Robots Destroyed", type: 40 },
	{ name: "Gib Kills", type: 23 },
	{ name: "Headshot Kills", type: 21 },
	{ name: "Heavies Killed", type: 14 },
	{ name: "Kills During Halloween", type: 45 },
	{ name: "Kills during Victory Time", type: 67 },
	{ name: "Kills Under A Full Moon", type: 27 },
	{ name: "Kills While Explosive-Jumping", type: 34 },
	{ name: "Kills While Invuln ÜberCharged", type: 49 },
	{ name: "Kills While Low Health", type: 44 },
	{ name: "Killstreaks Ended", type: 80 },
	{ name: "Long-Distance Kills", type: 62 },
	{ name: "Medics Killed", type: 18 },
	{ name: "Medics Killed That Have Full ÜberCharge", type: 38 },
	{ name: "Not Crit nor MiniCrit Kills", type: 93 },
	{ name: "Player Hits", type: 94 },
	{ name: "Point Blank Kills", type: 85 },
	{ name: "Posthumous Kills", type: 31 },
	{ name: "Projectiles Reflected", type: 20 },
	{ name: "Pyros Killed", type: 15 },
	{ name: "Revenges", type: 30 },
	{ name: "Robot Scouts Destroyed", type: 68 },
	{ name: "Robot Spies Destroyed", type: 74 },
	{ name: "Robots Destroyed", type: ROBOTS_DESTROYED },
	{ name: "Robots Killed During Halloween", type: 46 },
	{ name: "Sappers Removed", type: 36 },
	{ name: "Scouts Killed", type: 10 },
	{ name: "Snipers Killed", type: 11 },
	{ name: "Soldiers Killed", type: 12 },
	{ name: "Spies Killed", type: 16 },
	{ name: "Submerged Enemy Kills", type: 48 },
	{ name: "Tanks Destroyed", type: 61 },
	{ name: "Taunt Kills", type: 77 },
	{ name: "Taunting Player Kills", type: 89 },
	{ name: "Teammates Extinguished", type: 32 },
	{ name: "Unusual-Wearing Player Kills", type: 78 },
];

/** A weapon has room for this many, as in TF2. */
export const MAX_STRANGE_PARTS = 3;

/** The parts of a Strange weapon whose owner picked none yet. */
export const DEFAULT_STRANGE_PARTS: readonly number[] = [ROBOTS_DESTROYED];

/** The part that counts this, or undefined when Titan has none for it. */
export const strangePart = (type: number): StrangePart | undefined =>
	STRANGE_PARTS.find((part) => part.type === type);

/** The parts of a Strange weapon as saved: none saved is the default, an
 * empty list is a weapon without parts. */
export const strangePartsOf = (
	parts: readonly number[] | undefined
): readonly number[] => parts ?? DEFAULT_STRANGE_PARTS;

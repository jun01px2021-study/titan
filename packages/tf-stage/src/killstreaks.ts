// Killstreaks as the stage shows them: the sheen that runs over a Specialized
// or Professional weapon (sheen.ts) and the killstreaker in the eyes of who
// holds a Professional one. The game shows them from five kills in a row and
// at full strength from ten; the stage always shows the full strength.

import type { MercSpec } from "./merc-spec";
import type { TeamId } from "./team";

/** What a killstreak kit gave the weapon in his hands. */
export interface Killstreaked {
	/** An Australium shines brighter. */
	australium?: true;
	/** TF2's id of the effect in his eyes (attribute 2013), 2002 to 2008. */
	killstreaker?: number;
	/** TF2's sheen id (attribute 2014), 1 to 7. */
	sheen: number;
}

/** Red, green and blue. */
export type Rgb = readonly [number, number, number];

/** A sheen's two colours in the game's code, 0 to 255: `band` runs over the
 * weapon, `eyes` colours the killstreaker. */
interface SheenColours {
	band: Rgb;
	eyes: Rgb;
}

const TEAM_SHINE = 1;

const TEAM_SHINE_BLU: SheenColours = {
	band: [40, 98, 200],
	eyes: [0, 92, 255],
};

/** Each sheen by TF2's id, as the game client has them (killstreak_params_t in
 * c_tf_player.cpp, Source SDK 2013); Team Shine is the RED one here. */
const SHEENS: ReadonlyMap<number, SheenColours> = new Map([
	[TEAM_SHINE, { band: [200, 20, 15], eyes: [255, 118, 118] }],
	// Deadly Daffodil
	[2, { band: [242, 172, 10], eyes: [255, 237, 138] }],
	// Manndarin
	[3, { band: [255, 75, 5], eyes: [255, 111, 5] }],
	// Mean Green
	[4, { band: [100, 255, 10], eyes: [230, 255, 60] }],
	// Agonizing Emerald
	[5, { band: [40, 255, 70], eyes: [103, 255, 121] }],
	// Villainous Violet
	[6, { band: [105, 20, 255], eyes: [105, 20, 255] }],
	// Hot Rod
	[7, { band: [255, 30, 255], eyes: [255, 120, 255] }],
]);

/** The colours of a sheen on a team; none for an id the game does not have. */
export function sheenColours(
	sheen: number,
	team: TeamId
): SheenColours | undefined {
	return sheen === TEAM_SHINE && team === "blu"
		? TEAM_SHINE_BLU
		: SHEENS.get(sheen);
}

/** The killstreaker in a merc's eyes. */
export interface Eyes {
	/** The colour his sheen gives it, 0 to 1. */
	colour: Rgb;
	/** The id its particles are exported by (tools/tf-assets/unusual_fx.py). */
	effect: number;
	/** The class model's attachments it plays at. */
	points: readonly string[];
}

/** The item schema has the killstreakers' particles this far above their own
 * ids (22002 is Fire Horns), so they never meet an unusual effect's. */
const PARTICLES = 20_000;

/** The id a killstreaker's particles are exported by (fx/<id>.json). */
export const killstreakerParticles = (killstreaker: number): number =>
	PARTICLES + killstreaker;

/**
 * What plays in the merc's eyes with this weapon in his hands. The game
 * colours the killstreaker by the sheen, so it takes both. The Demoman has
 * one eye.
 */
export function eyesOf(
	streak: Killstreaked | null | undefined,
	{ cls, team = "red" }: Pick<MercSpec, "cls" | "team">
): Eyes | undefined {
	if (!streak?.killstreaker) {
		return;
	}
	const colours = sheenColours(streak.sheen, team);
	if (!colours) {
		return;
	}
	const [red, green, blue] = colours.eyes;
	return {
		colour: [red / 255, green / 255, blue / 255],
		effect: killstreakerParticles(streak.killstreaker),
		points: cls === "demoman" ? ["eyeglow_R"] : ["eyeglow_L", "eyeglow_R"],
	};
}

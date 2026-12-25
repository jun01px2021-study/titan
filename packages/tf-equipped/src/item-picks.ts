// What one class wears, as the stage dresses a merc: item picks (definition
// index, gold, paint, war paint, style) and the unusual effect over his head.

import type { ClassLoadout } from "./contract";
import {
	COSMETIC_POSITIONS,
	LOADOUT_POSITIONS,
	type TfTeam,
} from "./positions";

/** One item for the stage to put on; @hype/tf-stage dresses mercs with this type. */
export interface ItemPick {
	/** The gold version of a weapon that has one. */
	australium?: boolean;
	defindex: number;
	/** A weapon with Festive lights on it. */
	festive?: boolean;
	/** TF2's id of the effect in the eyes of who holds this weapon. */
	killstreaker?: number;
	/** The paint colour for the merc's team, 0xRRGGBB. */
	paint?: number;
	/** TF2's id of a killstreak weapon's sheen. */
	sheen?: number;
	/** The war paint or skin of a weapon, by its paint kit's number. */
	skin?: number;
	style?: number;
	/** How worn the war paint is: 1 (Factory New) to 5. */
	wear?: number;
}

/** The class's worn items in loadout order, painted for `team`. */
export function toItemPicks(loadout: ClassLoadout, team: TfTeam): ItemPick[] {
	return LOADOUT_POSITIONS.flatMap((position) => {
		const item = loadout[position];
		if (!item) {
			return [];
		}
		return [
			{
				...(item.australium ? { australium: true } : {}),
				defindex: item.defindex,
				...(item.festivized ? { festive: true } : {}),
				...(item.killstreaker ? { killstreaker: item.killstreaker } : {}),
				...(item.paint ? { paint: item.paint[team] } : {}),
				...(item.sheen ? { sheen: item.sheen } : {}),
				...(item.style === undefined ? {} : { style: item.style }),
			},
		];
	});
}

/** The unusual effect of the first cosmetic that has one: what the stage shows over the head. */
export function headEffect(loadout: ClassLoadout): number | undefined {
	for (const position of COSMETIC_POSITIONS) {
		const effect = loadout[position]?.effect;
		if (effect !== undefined) {
			return effect;
		}
	}
}

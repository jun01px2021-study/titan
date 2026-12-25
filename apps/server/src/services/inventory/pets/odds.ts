// The published odds of a pet egg (#1608), made from the very numbers the roll
// uses (@hype/contracts/pets/genes, the species list and the effects), so they can't differ.
import type { PetOddsResponse } from "@hype/contracts/pets/api";
import {
	PET_RARITIES,
	PET_RARITY_ODDS,
	PET_ROLL_ODDS,
	PET_ROLLED_PERKS,
} from "@hype/contracts/pets/genes";
import { EGG_SPECIES } from "@hype/contracts/pets/species";
import { UNUSUAL_PET_CHANCE_PCT } from "@hype/contracts/pets/unusual";
import { UNUSUAL_PET_EFFECTS } from "@hype/contracts/pets/unusual-list";

/** Percent with at most two digits after the point. */
const percent = (part: number, whole: number): number =>
	Math.round((part / whole) * 10_000) / 100;

export function petOdds(): PetOddsResponse {
	const total = PET_RARITIES.reduce((sum, r) => sum + PET_RARITY_ODDS[r], 0);
	return {
		colourPct: PET_ROLL_ODDS.colourPct,
		perks: [...PET_ROLLED_PERKS],
		rarities: PET_RARITIES.map((rarity, at) => ({
			chancePct: percent(PET_RARITY_ODDS[rarity], total),
			effectPct: PET_ROLL_ODDS.effectPct[at] ?? 0,
			rarity,
			secondPerkPct: PET_ROLL_ODDS.secondPerkPct[at] ?? 0,
		})),
		skinPct: PET_ROLL_ODDS.skinPct,
		species: EGG_SPECIES.map(({ id, name }) => ({
			chancePct: percent(1, EGG_SPECIES.length),
			id,
			name,
		})),
		unusual: {
			chancePct: UNUSUAL_PET_CHANCE_PCT,
			effects: UNUSUAL_PET_EFFECTS.length,
		},
	};
}

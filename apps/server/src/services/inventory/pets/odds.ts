// The published odds of a pet egg (#1608), made from the very numbers the roll
// uses (@hype/contracts/pets/egg-pools, genes and the effects), so they can't differ.
import type { PetOddsResponse } from "@hype/contracts/pets/api";
import { petEggPool } from "@hype/contracts/pets/egg-pools";
import {
	PET_RARITIES,
	PET_ROLL_ODDS,
	PET_ROLLED_PERKS,
} from "@hype/contracts/pets/genes";
import { UNUSUAL_PET_CHANCE_PCT } from "@hype/contracts/pets/unusual";
import { UNUSUAL_PET_EFFECTS } from "@hype/contracts/pets/unusual-list";

/** Percent with at most two digits after the point. */
const percent = (part: number, whole: number): number =>
	Math.round((part / whole) * 10_000) / 100;

/** The odds of the egg with this item `function` (#2001). */
export function petOdds(egg?: string | null): PetOddsResponse {
	const { odds, species } = petEggPool(egg);
	const total = PET_RARITIES.reduce((sum, r) => sum + odds[r], 0);
	return {
		colourPct: PET_ROLL_ODDS.colourPct,
		perks: [...PET_ROLLED_PERKS],
		rarities: PET_RARITIES.map((rarity, at) => ({
			chancePct: percent(odds[rarity], total),
			effectPct: PET_ROLL_ODDS.effectPct[at] ?? 0,
			rarity,
			secondPerkPct: PET_ROLL_ODDS.secondPerkPct[at] ?? 0,
		})),
		skinPct: PET_ROLL_ODDS.skinPct,
		species: species.map(({ id, name }) => ({
			chancePct: percent(1, species.length),
			id,
			name,
		})),
		unusual: {
			chancePct: UNUSUAL_PET_CHANCE_PCT,
			effects: UNUSUAL_PET_EFFECTS.length,
		},
	};
}

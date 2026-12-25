/// <reference types="bun" />
// The pets that open in 3D (#2037) are the pets of the game: the model, the
// size and the effects are those of pets.cfg and of TF2's effect list.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { PET_EFFECTS } from "@hype/contracts/pets/gene-looks";
import { PET_SPECIES } from "@hype/contracts/pets/species";
import { UNUSUAL_HAT_ROWS } from "@hype/contracts/unusual-hat-rows";

import { PET_EFFECT_IDS, PET_MODELS, petModelOf } from "./pet-model";

const PETS_CFG = readFileSync(
	new URL(
		"../../../../../game/tf/addons/sourcemod/configs/pets.cfg",
		import.meta.url
	),
	"utf8"
);

/** A key of one species in pets.cfg. */
function inConfig(id: string, key: string): string | undefined {
	const block = new RegExp(`^\\t"${id}"\\r?\\n\\t\\{([\\s\\S]*?)^\\t\\}`, "m");
	const line = new RegExp(`^\\t\\t"${key}"\\s+"([^"]*)"`, "m");
	return line.exec(block.exec(PETS_CFG)?.[1] ?? "")?.[1];
}

describe("the models of the pets", () => {
	for (const [id, row] of Object.entries(PET_MODELS)) {
		test(`species ${id} has its own model and size`, () => {
			expect(inConfig(id, "model")).toBe(`models/${row.model}.mdl`);
			expect(Number(inConfig(id, "modelscale"))).toBe(row.scale);
			const species = PET_SPECIES.get(Number(id));
			expect(row.skins ?? 1).toBeLessThanOrEqual(species?.skins ?? 0);
			// Without its normal skin it would never show.
			expect(species?.skin).toBeLessThan(row.skins ?? 1);
		});
	}

	test("a pet in a skin that the file does not have keeps its picture", () => {
		expect(petModelOf({ skin: 0, species: 69 })).not.toBeNull();
		expect(petModelOf({ skin: 1, species: 69 })).toBeNull();
		expect(petModelOf({ skin: 1, species: 70 })).not.toBeNull();
	});

	test("no pet and a species without a file have no model", () => {
		expect(petModelOf(null)).toBeNull();
		expect(petModelOf({ skin: 0, species: 1 })).toBeNull();
	});
});

test("every small effect of a pet has TF2's number", () => {
	const ids = new Map(
		UNUSUAL_HAT_ROWS.map((row) => {
			const [id, , system = ""] = row.split("|");
			return [system, Number(id)];
		})
	);
	for (const system of PET_EFFECTS.filter(Boolean)) {
		expect(PET_EFFECT_IDS[system]).toBe(ids.get(system) ?? 0);
	}
});

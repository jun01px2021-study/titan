// The pets docs page (apps/fumadocs/content/docs/economy/pets.mdx) quotes the
// odds, levels, perks and foods: each number on it is compared with the
// constant the server rolls or counts with. Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	PET_FAVOURITE_BONUS,
	PET_FED_ABOVE,
	PET_FOODS,
	PET_FULL_MINUTES,
} from "@hype/contracts/pets/care";
import {
	PET_MOODS,
	PET_RARITIES,
	PET_RARITY_ODDS,
	PET_ROLL_ODDS,
	type PetGenes,
	type PetRarity,
} from "@hype/contracts/pets/genes";
import { PET_NAME_MAX } from "@hype/contracts/pets/names";
import {
	PET_LEVEL_MAX,
	PET_LEVEL_XP,
	petPerks,
} from "@hype/contracts/pets/perks";
import { PET_SIZE_LIMITS, PET_SPECIES } from "@hype/contracts/pets/species";
import { petPercent } from "@hype/contracts/pets/words";

const page = readFileSync(
	join(import.meta.dir, "../../fumadocs/content/docs/economy/pets.mdx"),
	"utf8"
).replaceAll("\r\n", "\n");

const row = (...cells: (string | number)[]) => `| ${cells.join(" | ")} |`;

/** The XP perk of a fed pet with that perk alone. */
const alone = (rarity: PetRarity, level: number): string => {
	const genes: PetGenes = {
		perk1: { hidden: [0, 0], shown: 1 },
		strength: { hidden: [0, 0], shown: PET_RARITIES.indexOf(rarity) },
	};
	return petPercent(petPerks(genes, level, "fed").xp ?? 0);
};

describe("the pets docs quote the rules", () => {
	test.each([...PET_RARITIES])("what an egg gives: %s", (rarity) => {
		const at = PET_RARITIES.indexOf(rarity);
		expect(page).toContain(
			row(
				rarity,
				petPercent(PET_RARITY_ODDS[rarity]),
				`${PET_ROLL_ODDS.effectPct[at]}%`,
				`${PET_ROLL_ODDS.secondPerkPct[at]}%`
			)
		);
	});

	test("the rest of an egg", () => {
		expect(page).toContain(`**${PET_SPECIES.size} species**`);
		expect(page).toContain(`in ${PET_ROLL_ODDS.colourPct}% of the hatches`);
		expect(page).toContain(`in ${PET_ROLL_ODDS.skinPct}% of the hatches`);
		expect(page).toContain(
			`between ${PET_SIZE_LIMITS.min}% and ${PET_SIZE_LIMITS.max}%`
		);
		for (const mood of PET_MOODS) {
			expect(page).toContain(mood);
		}
	});

	test("levels", () => {
		expect(page).toContain(`highest level is **${PET_LEVEL_MAX}**`);
		for (const [at, xp] of PET_LEVEL_XP.entries()) {
			expect(page).toContain(row(at + 1, xp.toLocaleString("en-US")));
		}
	});

	test.each([...PET_RARITIES])("perks: %s", (rarity) => {
		expect(page).toContain(
			row(rarity, alone(rarity, 1), alone(rarity, PET_LEVEL_MAX))
		);
	});

	test("food", () => {
		expect(page).toContain(`lasts **${PET_FULL_MINUTES / 60} hours** of play`);
		expect(page).toContain(
			row("Fed", `More than ${PET_FED_ABOVE}%`, "In full")
		);
		expect(PET_FAVOURITE_BONUS).toBe(50);
		expect(page).toContain("fills half as much again");
		for (const { fill, name } of Object.values(PET_FOODS)) {
			expect(page).toContain(row(name, `${fill}%`));
		}
	});

	test("names", () => {
		expect(page).toContain(`**${PET_NAME_MAX} characters**`);
	});
});

// Pets as items (#1608): the species in @hype/contracts and pets.cfg are the
// same pets. An owned pet is stored by its number in that file, so a number
// that moves would turn one pet into another. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isPetFoodKey } from "../../packages/contracts/src/pets/care";
import {
	PET_SIZE_LIMITS,
	PET_SPECIES,
} from "../../packages/contracts/src/pets/species";

const ROOT = join(import.meta.dir, "..", "..");
const CONFIG = readFileSync(
	join(ROOT, "game/tf/addons/sourcemod/configs/pets.cfg"),
	"utf8"
).replaceAll("\r\n", "\n");

const PET_BLOCK = /\n\t"(\d+)"\s*\n\t\{(.*?)\n\t\}/gs;
const KEY_VALUE = /\n\t\t"(\w+)"\s+"([^"]*)"/g;

const IN_CONFIG = [...CONFIG.matchAll(PET_BLOCK)].map(([, number, block]) => {
	const keys = new Map(
		[...(block ?? "").matchAll(KEY_VALUE)].map((m) => [m[1], m[2] ?? ""])
	);
	const numberOf = (key: string, without: number) =>
		Number(keys.get(key)?.trim() || without);
	return {
		colourable: keys.get("can_be_colored")?.trim() === "1",
		favourite: keys.get("favourite_food") ?? "",
		id: Number(number),
		name: keys.get("name")?.trim() ?? "",
		size: {
			max: numberOf("size_max", PET_SIZE_LIMITS.max),
			min: numberOf("size_min", PET_SIZE_LIMITS.min),
		},
		skin: numberOf("skin", 0),
		skins: numberOf("skins", 1),
	};
});

describe("pets.cfg and the species in @hype/contracts", () => {
	test("have the same pets under the same numbers", () => {
		expect(IN_CONFIG.map(({ id }) => id)).toEqual(
			IN_CONFIG.map((_pet, at) => at + 1)
		);
		expect(IN_CONFIG.length).toBeGreaterThanOrEqual(161);
		// A difference: change packages/contracts/src/pets/species-rows.ts too.
		const inContract: unknown[] = [...PET_SPECIES.values()];
		expect(inContract).toEqual(IN_CONFIG);
	});

	test("every species likes a food that exists", () => {
		const without = IN_CONFIG.filter((pet) => !isPetFoodKey(pet.favourite));
		expect(without).toEqual([]);
	});

	test("no size limit goes past what a pet may ever be", () => {
		const outside = IN_CONFIG.filter(
			({ size }) =>
				size.min < PET_SIZE_LIMITS.min ||
				size.max > PET_SIZE_LIMITS.max ||
				size.min > size.max
		);
		expect(outside).toEqual([]);
	});
});

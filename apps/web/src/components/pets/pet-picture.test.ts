import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { petPicture } from "@hype/contracts/pets/picture";
import { PET_SPECIES } from "@hype/contracts/pets/species";

// Every pet species has its picture as a file (#1608).
const ART = join(import.meta.dir, "../../../public/art/pets/items");
const pictures = [...PET_SPECIES.values()].map(petPicture);

describe("pet pictures", () => {
	test("no two species share one", () => {
		expect(new Set(pictures).size).toBe(PET_SPECIES.size);
	});

	test("are all in public/art/pets/items, and no more", () => {
		const files = readdirSync(ART).map((file) => `art/pets/items/${file}`);
		expect(files.sort()).toEqual([...pictures].sort());
	});

	test("are named after the species", () => {
		const of = (name: string) => petPicture({ name });
		expect(of("Seal")).toBe("art/pets/items/seal.webp");
		expect(of("Sledder's Sidekick")).toBe(
			"art/pets/items/sledders-sidekick.webp"
		);
		expect(of("TF2 Ghost w/o Hat")).toBe(
			"art/pets/items/tf2-ghost-w-o-hat.webp"
		);
	});
});

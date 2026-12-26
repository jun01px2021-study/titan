import { describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { ACHIEVEMENTS } from "./catalog";

const ART = join(import.meta.dir, "../../../public/art/achievements");

describe("achievement emblems", () => {
	it("has one picture of its own for every achievement", () => {
		const emblems = ACHIEVEMENTS.map((a) => a.emblem);
		expect(new Set(emblems).size).toBe(ACHIEVEMENTS.length);
		for (const emblem of emblems) {
			expect(existsSync(join(ART, `${emblem}.webp`))).toBe(true);
		}
	});
});

// The names TF2 gives items, by their attributes.
import { describe, expect, test } from "bun:test";

import { specDisplayName } from "./naming";

const CAPTAIN = 378;
const LAUNCHER = 205;
const SCATTERGUN = 200;
const OWL = 14;

describe("specDisplayName", () => {
	test("quality, effect, killstreak and Australium, in the game's order", () => {
		expect(
			specDisplayName(
				{ defindex: CAPTAIN, effect: 13, quality: "unusual" },
				"The Team Captain",
				"Burning Flames"
			)
		).toBe("Burning Flames Team Captain");
		expect(
			specDisplayName(
				{
					australium: true,
					defindex: LAUNCHER,
					killstreak: 3,
					quality: "strange",
				},
				"Rocket Launcher"
			)
		).toBe("Strange Professional Killstreak Australium Rocket Launcher");
		expect(
			specDisplayName(
				{ defindex: CAPTAIN, quality: "unique" },
				"The Team Captain"
			)
		).toBe("The Team Captain");
	});

	test("a skin before the weapon and its wear at the end", () => {
		const skinned = { defindex: SCATTERGUN, skin: OWL, wear: 1 } as const;
		expect(
			specDisplayName(
				{ ...skinned, quality: "decorated" },
				"Scattergun",
				undefined,
				"Night Owl"
			)
		).toBe("Night Owl Scattergun (Factory New)");
		expect(
			specDisplayName(
				{ ...skinned, effect: 701, quality: "strange" },
				"Scattergun",
				"Hot",
				"Night Owl"
			)
		).toBe("Strange Hot Night Owl Scattergun (Factory New)");
	});

	test("a wear alone, and a decorated weapon that names neither", () => {
		expect(
			specDisplayName({ defindex: SCATTERGUN, wear: 3 }, "Scattergun")
		).toBe("Scattergun (Field-Tested)");
		expect(
			specDisplayName(
				{ defindex: SCATTERGUN, quality: "decorated" },
				"Scattergun"
			)
		).toBe("Decorated Weapon Scattergun");
	});
});

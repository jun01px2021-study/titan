/// <reference types="bun" />

// What the builder offers beside skin, wear and effect: the killstreak with
// its sheen and killstreaker, and the Halloween spells.

import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { KillstreakFields } from "./killstreak-fields";
import { type KitItem, withKillstreak, withSpell } from "./loadout-kit";
import { SpellFields } from "./spell-fields";
import { wornLook, wornWords } from "./worn-look";

const ignore = () => undefined;

describe("killstreak fields", () => {
	const html = (pick: Omit<KitItem, "defindex">) =>
		renderToStaticMarkup(
			<KillstreakFields
				onChange={ignore}
				pick={{ defindex: 18, ...pick }}
				slot="primary"
			/>
		);

	test("each tier offers what it brings", () => {
		expect(html({})).toContain(">Killstreak<");
		expect(html({})).not.toContain(">Sheen<");
		expect(html({ killstreak: 1 })).not.toContain(">Sheen<");
		expect(html({ killstreak: 2 })).toContain(">Sheen<");
		expect(html({ killstreak: 2 })).not.toContain(">Killstreaker<");
		expect(html({ killstreak: 3 })).toContain(">Sheen<");
		expect(html({ killstreak: 3 })).toContain(">Killstreaker<");
	});

	test("a lower tier drops what it can't have", () => {
		const full = { defindex: 18, killstreak: 3, killstreaker: 2003, sheen: 7 };
		const streak = { killstreaker: 2003, sheen: 7 };
		expect(
			withKillstreak("primary", full, { killstreak: 2, ...streak })
		).toEqual({ defindex: 18, killstreak: 2, sheen: 7 });
		expect(
			withKillstreak("primary", full, { killstreak: undefined, ...streak })
		).toEqual({ defindex: 18 });
	});
});

test("a killstreak is worn by the names of its parts", () => {
	const look = wornLook(
		{
			killstreak: 3,
			killstreaker: 2002,
			sheen: 7,
			skin: 3,
			style: 0,
			unusual: 701,
			wear: 1,
		},
		{ effect: "Hot" }
	);
	expect(look).toMatchObject({
		effect: "Hot",
		killstreak: true,
		killstreaker: "Fire Horns",
		sheen: "Hot Rod",
		skin: "#3 (Factory New)",
		style: 1,
	});
	expect(wornWords("Shovel", wornLook({}), undefined)).toBe("Shovel");
});

describe("spell fields", () => {
	const html = (
		cls: "scout" | "soldier",
		slot: "cosmetic1" | "primary" | "taunt"
	) =>
		renderToStaticMarkup(
			<SpellFields
				cls={cls}
				onChange={ignore}
				pick={{ defindex: 18 }}
				slot={slot}
			/>
		);

	test("an item shows only the kinds it can hold", () => {
		for (const kind of ["Paint spell", "Footprints", "Voice spell"]) {
			expect(html("soldier", "cosmetic1")).toContain(kind);
		}
		expect(html("soldier", "primary")).toContain("Explosion spell");
		expect(html("scout", "primary")).toContain("Kill spell");
		expect(html("scout", "primary")).not.toContain("Explosion spell");
		expect(html("scout", "taunt")).toBe("");
		expect(html("soldier", "cosmetic1")).toContain(">Halloween spells<");
	});

	test("one spell of a kind: a new one takes the old one's place", () => {
		const hat = { defindex: 378, spells: ["die-job" as const] };
		const both = withSpell(hat, 1006, "voices-from-below");
		expect(both.spells).toEqual(["die-job", "voices-from-below"]);
		const other = withSpell(both, 1004, "spectral-spectrum");
		expect(other.spells).toEqual(["spectral-spectrum", "voices-from-below"]);
		const none = withSpell(withSpell(other, 1004, undefined), 1006, undefined);
		expect(none).toEqual({ defindex: 378 });
	});

	// A hat with a paint spell and no paint looked like a lost paint (#1909).
	test("a paint and a paint spell stay next to each other", () => {
		const painted = { defindex: 666, paint: 8_289_918 };
		const both = withSpell(painted, 1004, "spectral-spectrum");
		expect(both).toEqual({ ...painted, spells: ["spectral-spectrum"] });
		expect(withSpell(both, 1004, undefined)).toEqual(painted);
		expect(wornWords("The B.M.O.C.", wornLook(both), both.paint)).toBe(
			"The B.M.O.C., Halloween: Spectral Spectrum (spell only active during event), Paint Color: Aged Moustache Grey"
		);
	});
});

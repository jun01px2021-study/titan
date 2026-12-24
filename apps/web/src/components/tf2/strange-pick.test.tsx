/// <reference types="bun" />

// The Strange Parts of a picked weapon (#1911): their choice, link, save,
// numbers and name.

import { describe, expect, test } from "bun:test";
import type { WeaponCounts } from "@hype/contracts/tf2-creations/active";
import { gameDefindex } from "@hype/contracts/tf2-items/gold";
import { renderToStaticMarkup } from "react-dom/server";

import type { KitItem } from "./loadout-kit";
import { readLoadout, writeLoadout } from "./loadout-link";
import { kitPayload, payloadLoadout } from "./loadouts/loadout-payload";
import { QualityField } from "./quality-field";
import { StrangePartFields } from "./strange-part-fields";
import { rankedName, strangeLook, withPart } from "./strange-pick";

const HEADSHOTS = 21;
const ROBOTS = 39;
const DAMAGE = 82;
const STRANGE: KitItem = { defindex: 18, quality: "strange" };
const COUNTS: WeaponCounts = {
	weapons: [{ defindex: 18, kills: 7, parts: [{ count: 3, type: ROBOTS }] }],
};

describe("the parts of a Strange weapon", () => {
	test("it starts with Robots Destroyed, which is not kept", () => {
		const two = withPart(STRANGE, 1, HEADSHOTS);
		expect(two.parts).toEqual([ROBOTS, HEADSHOTS]);
		expect(withPart(two, 1, undefined)).toEqual(STRANGE);
	});

	test("a weapon without any stays without any", () => {
		const none = withPart(STRANGE, 0, undefined);
		expect(none.parts).toEqual([]);
		expect(strangeLook("primary", none)?.parts).toEqual([]);
		expect(withPart(none, 0, ROBOTS)).toEqual(STRANGE);
	});

	test("the field offers the next place, up to three", () => {
		const html = (parts?: number[]) =>
			renderToStaticMarkup(
				<StrangePartFields
					onChange={() => undefined}
					pick={{ ...STRANGE, parts }}
				/>
			);
		expect(html([])).not.toContain("Strange Part 2");
		expect(html()).toContain("Strange Part 2");
		expect(html([ROBOTS, HEADSHOTS, DAMAGE])).toContain("Strange Part 3");
		expect(html([ROBOTS, HEADSHOTS, DAMAGE])).not.toContain("Strange Part 4");
	});

	test("a save keeps them", () => {
		const kit = { primary: { ...STRANGE, parts: [HEADSHOTS] } };
		const saved = kitPayload("soldier", "primary", kit);
		expect(payloadLoadout(saved, "").kit).toEqual(kit);
	});
});

describe("the parts in a link", () => {
	const read = (pick: string) => readLoadout(`c=soldier&${pick}`)?.kit?.primary;

	test("they come back from their link", () => {
		for (const parts of [[], [HEADSHOTS], [ROBOTS, HEADSHOTS, DAMAGE]]) {
			const kit = { primary: { ...STRANGE, parts } };
			const link = writeLoadout({
				cls: "soldier",
				effect: "",
				held: "primary",
				kit,
				name: "",
			});
			expect(readLoadout(link)?.kit).toEqual(kit);
		}
	});

	test("only a Strange weapon has them, each once and known", () => {
		expect(read("primary=18-q11")).toEqual(STRANGE);
		expect(read("primary=18-r21")).toEqual({ defindex: 18 });
		expect(read("primary=18-q11-r21.21.9999")?.parts).toEqual([HEADSHOTS]);
	});
});

describe("what a Strange weapon counted", () => {
	test("it is there for a Strange weapon alone", () => {
		expect(strangeLook("primary", { defindex: 18 }, COUNTS)).toBeUndefined();
		expect(strangeLook("cosmetic1", STRANGE, COUNTS)).toBeUndefined();
	});

	test("without numbers it names the parts", () => {
		expect(strangeLook("primary", STRANGE)).toEqual({
			kills: undefined,
			parts: [{ count: undefined, name: "Robots Destroyed" }],
		});
	});

	test("nothing counted yet is zero", () => {
		const pick = { ...STRANGE, defindex: 228, parts: [HEADSHOTS] };
		const strange = strangeLook("primary", pick, COUNTS);
		expect(strange?.kills).toBe(0);
		expect(strange?.parts[0]?.count).toBe(0);
	});

	test("the name moves up with the kills", () => {
		const name = "Strange Rocket Launcher";
		const gold = gameDefindex({ australium: true, defindex: 18 });
		const counts = {
			weapons: [{ defindex: gold, kills: 1000, parts: [] }],
		};
		const pick = { ...STRANGE, australium: true };
		expect(rankedName(name, strangeLook("primary", pick, counts))).toBe(
			"Face-Melting Rocket Launcher"
		);
		expect(rankedName(name, strangeLook("primary", pick))).toBe(name);
		expect(rankedName(name, undefined)).toBe(name);
	});

	test("the quality field says the rank and what the next one takes", () => {
		const html = renderToStaticMarkup(
			<QualityField
				onChange={() => undefined}
				pick={STRANGE}
				strange={{ kills: 1000, parts: [{ count: 5, name: "Taunt Kills" }] }}
			/>
		);
		expect(html).toContain("Face-Melting, Kills: 1,000. Taunt Kills: 5.");
		expect(html).toContain("more to");
	});
});

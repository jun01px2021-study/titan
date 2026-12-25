/// <reference types="bun" />

// The quality of a picked item (#1886): its choice, name, colour and link.

import { describe, expect, test } from "bun:test";
import { QUALITIES } from "@hype/contracts/tf2-trading/item-spec";
import { QUALITY_COLOR } from "@hype/contracts/tf2-trading/naming";
import { renderToStaticMarkup } from "react-dom/server";

import {
	cardName,
	ITEM_QUALITIES,
	withQuality,
	wornName,
	wornQuality,
	wornTone,
} from "./item-quality";
import { type KitItem, type SlotId, withGold, withLook } from "./loadout-kit";
import { readLoadout, writeLoadout } from "./loadout-link";
import { QualityField } from "./quality-field";
import { strangeLook } from "./strange-pick";

const ROCKET: KitItem = { defindex: 18 };

describe("the quality of a pick", () => {
	test("every quality TF2 has is offered once", () => {
		const offered = ITEM_QUALITIES.map(({ value }) => value);
		expect([...offered].sort()).toEqual([...QUALITIES].sort());
	});

	test("each quality has a dot in TF2's colour for it (#2008)", () => {
		for (const { mark, value } of ITEM_QUALITIES) {
			expect(mark).toEqual({ color: QUALITY_COLOR[value] });
		}
	});

	test("without a choice it is Unique, or Unusual with an effect", () => {
		expect(wornQuality(ROCKET)).toBe("unique");
		expect(wornQuality({ ...ROCKET, unusual: 701 })).toBe("unusual");
		expect(wornTone(ROCKET)).toBe(QUALITY_COLOR.unique);
	});

	test("the quality it has anyway is not kept", () => {
		const strange = withQuality(ROCKET, "strange");
		expect(strange).toEqual({ defindex: 18, quality: "strange" });
		expect(withQuality(strange, "unique")).toEqual(ROCKET);
		const burning = { ...ROCKET, unusual: 701 };
		expect(withQuality(burning, "unusual")).toEqual(burning);
		expect(withQuality(burning, "unique").quality).toBe("unique");
	});

	test("Strange Parts go when it is no longer Strange", () => {
		const strange: KitItem = { ...ROCKET, parts: [21], quality: "strange" };
		expect(withQuality(strange, "strange")).toEqual(strange);
		expect(withQuality(strange, "vintage")).toEqual({
			defindex: 18,
			quality: "vintage",
		});
		expect(withQuality(strange, "unique")).toEqual(ROCKET);
	});

	test("it stays next to an effect, a skin and gold", () => {
		const strange = withQuality(ROCKET, "strange");
		expect(withLook(strange, { effect: 701, skin: 3, wear: 1 })).toEqual({
			defindex: 18,
			quality: "strange",
			skin: 3,
			unusual: 701,
			wear: 1,
		});
		expect(withGold(strange, true).quality).toBe("strange");
	});

	test("the name says it as TF2 does", () => {
		const strange = withQuality(ROCKET, "strange");
		expect(wornName(ROCKET, "Rocket Launcher")).toBe("Rocket Launcher");
		expect(wornName(strange, "Rocket Launcher")).toBe(
			"Strange Rocket Launcher"
		);
		expect(wornName(strange, "The Black Box")).toBe("Strange Black Box");
		expect(
			wornName({ ...strange, skin: 3 }, "Rocket Launcher", "Night Owl")
		).toBe("Strange Night Owl Rocket Launcher");
		const owl = { ...ROCKET, skin: 3 };
		expect(wornName(owl, "Rocket Launcher", "Night Owl")).toBe(
			"Night Owl Rocket Launcher"
		);
	});

	test("the card's name says all TF2 puts in a name", () => {
		expect(cardName(ROCKET, "The Black Box")).toBe("The Black Box");
		expect(
			cardName(
				{ ...ROCKET, australium: true, killstreak: 3, unusual: 701 },
				"Australium Rocket Launcher"
			)
		).toBe("Unusual Professional Killstreak Australium Rocket Launcher");
		expect(
			cardName(
				{ ...ROCKET, festive: true, killstreak: 1, quality: "strange" },
				"The Black Box",
				"Night Owl"
			)
		).toBe("Strange Festivized Killstreak Night Owl Black Box");
	});
});

describe("the quality in a link", () => {
	const read = (pick: string) =>
		readLoadout(`c=soldier&primary=${pick}`)?.kit?.primary;

	test("every quality comes back from its link", () => {
		for (const quality of QUALITIES) {
			const kit = { primary: { ...ROCKET, festive: true, quality } };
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

	test("an older link has none, and an unknown number is left out", () => {
		expect(read("18-f1")).toEqual({ defindex: 18, festive: true });
		expect(read("18-q11")).toEqual({ defindex: 18, quality: "strange" });
		expect(read("18-q0")).toEqual({ defindex: 18, quality: "normal" });
		expect(read("18-q99")).toEqual(ROCKET);
	});
});

test("the field shows the quality, and that a Strange weapon counts", () => {
	const html = (pick: KitItem, slot: SlotId = "primary") =>
		renderToStaticMarkup(
			<QualityField
				onChange={() => undefined}
				pick={pick}
				strange={strangeLook(slot, pick)}
			/>
		);
	expect(html(ROCKET)).toContain(">Quality<");
	expect(html(ROCKET)).toContain(">Unique<");
	const strange: KitItem = { ...ROCKET, quality: "strange" };
	expect(html(strange)).toContain(">Strange<");
	expect(html(strange)).toContain("Counts your kills");
	expect(html(strange, "cosmetic1")).not.toContain("Counts your kills");
	expect(html(ROCKET)).not.toContain("Counts your kills");
});

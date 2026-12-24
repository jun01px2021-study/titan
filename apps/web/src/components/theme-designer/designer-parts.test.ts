/// <reference types="bun" />
// The small rules of the theme designer (#1783).
import { describe, expect, test } from "bun:test";
import type { ThemeLook } from "@hype/contracts/theme-look";

import { DESIGN_NAME_MAX, SITE_COLORS } from "./design-model";
import { draftLine } from "./draft-line";
import { fitFrame } from "./fit-frame";
import { parseLocalDraft } from "./local-draft";

const LOOK: ThemeLook = {
	...SITE_COLORS,
	motion: "none",
	pieces: {},
	scene: { id: "2fort", kind: "ready" },
};

describe("the line next to a design's name", () => {
	const changed = { ...LOOK, motion: "snow" as const };
	test("says what happens to the draft", () => {
		const working = { look: changed, saved: LOOK };
		expect(draftLine(working, "waiting")).toBe("Keeping...");
		expect(draftLine(working, "failed")).toBe("Not kept. Trying again");
		expect(draftLine(working, "refused")).toBe("Not kept");
		expect(draftLine(working, "kept")).toBe("Draft kept");
	});
	test("says when there is nothing to save, or nothing saved", () => {
		expect(draftLine({ look: LOOK, saved: LOOK }, "kept")).toBe("Saved");
		expect(draftLine({ look: LOOK, saved: null }, null)).toBe("Not saved yet");
	});
});

describe("the page in the preview", () => {
	test("a desktop page is never narrower than its layout", () => {
		const { height, scale, width } = fitFrame(
			{ height: 640, width: 640 },
			"desktop",
			false
		);
		expect(width).toBe(1280);
		expect(scale).toBe(0.5);
		expect(height).toBe(1280);
	});
	test("a phone fits into the box, and never grows", () => {
		const small = fitFrame({ height: 400, width: 900 }, "phone", false);
		expect(small).toEqual({ height: 800, scale: 0.5, width: 390 });
		const large = fitFrame({ height: 2000, width: 2000 }, "phone", false);
		expect(large.scale).toBe(1);
	});
	test("on a phone the page fills the box", () => {
		const { height, scale, width } = fitFrame(
			{ height: 360, width: 360 },
			"phone",
			true
		);
		expect(width).toBe(390);
		expect(width * scale).toBeCloseTo(360);
		expect(height * scale).toBeCloseTo(360);
	});
});

test("the player card fits into the box, on a page that fills it", () => {
	const large = fitFrame({ height: 1400, width: 1400 }, "card", false);
	expect(large.scale).toBe(1.4);
	expect(large.height).toBeCloseTo(1000);
	expect(large.width).toBeCloseTo(1000);
	const phone = fitFrame({ height: 240, width: 390 }, "card", true);
	expect(phone.scale).toBe(0.5);
	expect(phone.height).toBe(480);
});

describe("a draft kept on the device", () => {
	const read = (raw: unknown) => parseLocalDraft(JSON.stringify(raw));
	test("comes back whole", () => {
		const draft = { id: null, look: LOOK, name: "Mine" };
		expect(read(draft)).toEqual(draft);
	});
	test("a long name is cut", () => {
		const name = "x".repeat(DESIGN_NAME_MAX + 5);
		expect(read({ look: LOOK, name })?.name).toHaveLength(DESIGN_NAME_MAX);
	});
	test("anything else is no draft", () => {
		for (const text of [null, "", "{", "null", "[]"]) {
			expect(parseLocalDraft(text)).toBeNull();
		}
		expect(read({ look: { ...LOOK, day: {} }, name: "Mine" })).toBeNull();
		expect(read({ look: LOOK, name: " " })).toBeNull();
	});
});

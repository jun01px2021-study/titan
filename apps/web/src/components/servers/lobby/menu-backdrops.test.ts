import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";

import {
	backdropsFor,
	drawFromBag,
	HALLOWEEN_BACKDROPS,
	isHalloween,
	MENU_BACKDROPS,
	menuSrc,
	menuSrcSet,
} from "@/components/servers/lobby/menu-backdrops";

const PUBLIC = join(import.meta.dir, "../../../../public");

describe("drawFromBag", () => {
	test("shows every backdrop once before any repeats", () => {
		let bag: string[] | null = null;
		const seen: string[] = [];
		for (const _ of MENU_BACKDROPS) {
			const next = drawFromBag(bag);
			seen.push(next.pick.key);
			({ bag } = next);
		}
		expect(new Set(seen).size).toBe(MENU_BACKDROPS.length);
		expect(bag).toEqual([]);
	});

	test("refills an empty, missing or stale bag", () => {
		for (const bag of [null, [], ["gone-from-the-game"]]) {
			const next = drawFromBag(bag, () => 0);
			expect(next.bag).toHaveLength(MENU_BACKDROPS.length - 1);
		}
	});

	test("takes the next key of a kept bag", () => {
		expect(drawFromBag(["mvm", "upward"]).pick.key).toBe("mvm");
		expect(drawFromBag(["mvm", "upward"]).bag).toEqual(["upward"]);
	});
});

describe("backdropsFor", () => {
	test("Halloween's set runs through October only", () => {
		expect(backdropsFor(new Date(2027, 8, 30, 23, 59))).toBe(MENU_BACKDROPS);
		expect(backdropsFor(new Date(2027, 9, 1))).toBe(HALLOWEEN_BACKDROPS);
		expect(backdropsFor(new Date(2027, 9, 31, 23, 59))).toBe(
			HALLOWEEN_BACKDROPS
		);
		expect(backdropsFor(new Date(2027, 10, 1))).toBe(MENU_BACKDROPS);
	});

	test("the season halloween shows it at any time, another season does not", () => {
		const may = new Date(2027, 4, 1);
		expect(backdropsFor(may, "halloween")).toBe(HALLOWEEN_BACKDROPS);
		expect(backdropsFor(may, "christmas")).toBe(MENU_BACKDROPS);
		expect(isHalloween(may, "halloween")).toBe(true);
		expect(isHalloween(may, null)).toBe(false);
	});

	test("a bag from September is refilled with Halloween's", () => {
		const next = drawFromBag(["mvm"], () => 0, HALLOWEEN_BACKDROPS);
		expect(next.pick.key.startsWith("halloween")).toBe(true);
		expect(next.bag).toHaveLength(HALLOWEEN_BACKDROPS.length - 1);
	});
});

describe("menu pictures", () => {
	test("every listed size is served in both formats", () => {
		for (const b of [...MENU_BACKDROPS, ...HALLOWEEN_BACKDROPS]) {
			for (const w of b.widths) {
				for (const ext of ["avif", "webp"]) {
					const file = join(PUBLIC, `servers/menu/${b.key}-${w}.${ext}`);
					expect(existsSync(file)).toBe(true);
				}
			}
		}
	});

	test("srcset and fallback point at the served files", () => {
		const mvm = MENU_BACKDROPS.find((b) => b.key === "mvm");
		if (!mvm) {
			throw new Error("mvm missing");
		}
		expect(menuSrcSet(mvm, "avif")).toBe(
			"/servers/menu/mvm-1280.avif 1280w, /servers/menu/mvm-1920.avif 1920w, /servers/menu/mvm-2560.avif 2560w"
		);
		expect(menuSrc(mvm)).toBe("/servers/menu/mvm-2560.webp");
	});
});

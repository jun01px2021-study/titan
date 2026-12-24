/// <reference types="bun" />
// The theme designer's looks (#1783): how one starts, moves and compares.
import { describe, expect, test } from "bun:test";
import { flairOfKind, isKnownPiece } from "@hype/contracts/flair-catalog";
import {
	THEME_COVERS,
	THEME_FLAIR,
	themePieceId,
	themeSetIds,
} from "@hype/contracts/flair-themes";
import {
	cleanLook,
	OWN_THEME_ID,
	READY_SCENES,
	THEME_ZOOM_MAX,
	type ThemeLook,
} from "@hype/contracts/theme-look";
import { readableLook } from "@hype/contracts/theme-readable";

import {
	correctedTo,
	DESIGN_NAME_MAX,
	dragCrop,
	freeName,
	hslHex,
	isUnsaved,
	lookOfTheme,
	readyScenes,
	SITE_COLORS,
	sameLook,
	startOf,
	withPiece,
	zoomCrop,
} from "./design-model";
import { randomLook, randomScene } from "./random-look";

const LOOK: ThemeLook = {
	...SITE_COLORS,
	motion: "none",
	pieces: {},
	scene: { id: "2fort", kind: "ready" },
};
const [FRAME] = flairOfKind("frame");
const [THEME] = THEME_FLAIR;

/** Random numbers in a fixed order, over and over. */
const numbers = (...list: number[]) => {
	let at = 0;
	return () => {
		at += 1;
		return list[(at - 1) % list.length] ?? 0;
	};
};

describe("what a new design starts from", () => {
	test("the design worn now", () => {
		const own = { id: "one", look: LOOK };
		expect(startOf({ own, theme: OWN_THEME_ID })).toEqual({ look: LOOK });
	});
	test("a worn shop theme, whose colors the caller reads", () => {
		expect(startOf({ frame: FRAME?.id, theme: THEME?.id })).toEqual({
			pieces: { frame: FRAME?.id },
			theme: THEME?.id ?? "",
		});
	});
	test("the pieces worn now on the site's colors", () => {
		const start = startOf({ frame: FRAME?.id });
		expect("look" in start && start.look.pieces).toEqual({ frame: FRAME?.id });
	});
	test("the site's colors need no correction", () => {
		const { fixes } = readableLook(LOOK);
		expect(fixes).toEqual({ day: [], night: [] });
	});
});

describe("a shop theme as a design", () => {
	test("every one is a whole look with its own scene", () => {
		for (const { id } of THEME_FLAIR) {
			const look = lookOfTheme(id, SITE_COLORS, new Set(themeSetIds(id)));
			expect(Object.keys(look.pieces)).toHaveLength(5);
			expect(look.scene).toEqual({ kind: "theme", theme: id });
			expect(cleanLook(look, isKnownPiece)).toEqual(look);
		}
	});
	test("has only the pieces the member owns (#1850)", () => {
		const id = THEME?.id ?? "";
		const piece = themePieceId(id, "banner") ?? "";
		const look = lookOfTheme(id, SITE_COLORS, new Set([id, piece]));
		expect(look.pieces).toEqual({ banner: piece });
	});
});

describe("comparing looks", () => {
	test("the order of the fields does not matter", () => {
		const { day, scene, ...rest } = LOOK;
		expect(sameLook(LOOK, { scene, ...rest, day })).toBe(true);
		expect(sameLook(LOOK, { ...LOOK, motion: "snow" })).toBe(false);
	});
	test("a design is unsaved until its draft is its look", () => {
		expect(isUnsaved({ draft: null, look: null })).toBe(true);
		expect(isUnsaved({ draft: null, look: LOOK })).toBe(false);
		expect(isUnsaved({ draft: { ...LOOK }, look: LOOK })).toBe(false);
		expect(isUnsaved({ draft: { ...LOOK, motion: "fog" }, look: LOOK })).toBe(
			true
		);
	});
	test("a piece goes on and comes off", () => {
		const on = withPiece(LOOK, "frame", FRAME?.id ?? "");
		expect(on.pieces).toEqual({ frame: FRAME?.id });
		expect(withPiece(on, "frame", null)).toEqual(LOOK);
	});
});

describe("a free name", () => {
	test("counts on from the first one", () => {
		expect(freeName([])).toBe("My theme");
		expect(freeName(["My theme", "My theme 2"])).toBe("My theme 3");
	});
	test("a copy of a long name still fits", () => {
		const long = "x".repeat(DESIGN_NAME_MAX);
		const name = freeName([long], long);
		expect(name).toHaveLength(DESIGN_NAME_MAX);
		expect(name.endsWith(" 2")).toBe(true);
	});
});

test("the running season's scenes come first, none is lost", () => {
	expect(readyScenes(true)[0]?.id).toStartWith("xmas");
	expect(readyScenes(false)).toEqual([...READY_SCENES]);
	expect(readyScenes(true)).toHaveLength(READY_SCENES.length);
});

test("a corrected color is called darker or lighter", () => {
	expect(correctedTo("#888888", "#444444")).toBe("darker");
	expect(correctedTo("#888888", "#cccccc")).toBe("lighter");
});

describe("moving a picture", () => {
	const center = { x: 50, y: 50, zoom: 1 };
	const frame = { height: 90, width: 160 };
	const tall = { height: 1600, width: 1600 };

	test("only the way it stands out of the frame", () => {
		// 160 wide and 160 high: 70 pixels to move up and down, none sideways.
		expect(dragCrop(center, { x: 30, y: -7 }, frame, tall)).toEqual({
			x: 50,
			y: 60,
			zoom: 1,
		});
	});
	test("stops at the edge", () => {
		expect(dragCrop(center, { x: 0, y: 900 }, frame, tall).y).toBe(0);
		expect(dragCrop(center, { x: 0, y: -900 }, frame, tall).y).toBe(100);
	});
	test("the zoom stays in its limits", () => {
		expect(zoomCrop(center, 0).zoom).toBe(1);
		expect(zoomCrop(center, 99).zoom).toBe(THEME_ZOOM_MAX);
	});
});

describe("Surprise me", () => {
	test("a ready-made scene or a blend, always a whole look", () => {
		for (const random of [numbers(0.1, 0.5), numbers(0.9, 0.3, 0.7)]) {
			const look = randomLook(randomScene(random), [], new Set(), random);
			expect(cleanLook(look, isKnownPiece)).toEqual(look);
		}
	});
	test("wears only what the member owns", () => {
		const owned = new Set([FRAME?.id ?? ""]);
		const look = randomLook(LOOK.scene, [], owned, () => 0);
		expect(look.pieces).toEqual({ frame: FRAME?.id });
		const none = randomLook(LOOK.scene, [], new Set(), () => 0);
		expect(THEME_COVERS.some((kind) => none.pieces[kind])).toBe(false);
	});
});

test("a hue, a saturation and a lightness make a color", () => {
	expect(hslHex(0, 100, 50)).toBe("#ff0000");
	expect(hslHex(120, 100, 50)).toBe("#00ff00");
	expect(hslHex(-120, 100, 50)).toBe("#0000ff");
	expect(hslHex(200, 0, 100)).toBe("#ffffff");
});

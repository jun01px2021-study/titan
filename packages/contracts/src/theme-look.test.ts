import { describe, expect, test } from "bun:test";

import { cleanLoadout, isKnownPiece, wearFlair } from "./flair-catalog";
import { OWN_SITE_THEME_ITEM } from "./site-themes";
import { freshEffect, THEME_EFFECTS } from "./theme-effects";
import {
	cleanLook,
	OWN_THEME_ID,
	plainScene,
	READY_SCENES,
	readyScenePath,
	type ThemeLook,
} from "./theme-look";
import { themeLookInputSchema, themeLookSchema } from "./theme-look-schemas";
import { cleanEffects, cleanFinish } from "./theme-scenery";
import {
	DRAWN_SCENES,
	READY_SCENE_COUNT,
	THEME_PATTERNS,
	THEME_SCENE_GROUPS,
} from "./theme-scenes";

const UPLOAD = "0123456789abcdef0123456789abcdef";
const CROP = { x: 50, y: 40, zoom: 1.5 };

const LOOK: ThemeLook = {
	day: { button: "#7a4300", card: "#ffffff", page: "#f4efe4", text: "#221a10" },
	motion: "snow",
	night: {
		button: "#ffc46b",
		card: "#1d2230",
		page: "#10131c",
		text: "#f2f4fa",
	},
	pieces: { frame: "frame-ring", nameplate: "plate-theme-titan" },
	scene: { id: "2fort", kind: "ready" },
};

const RAIN = { amount: 50, direction: 190, id: "rain", size: 100, speed: 100 };

const picture = (url: string): ThemeLook["scene"] => ({
	desktop: CROP,
	kind: "picture",
	phone: CROP,
	upload: UPLOAD,
	url,
});

describe("cleanLook", () => {
	test("keeps a whole look, and a theme's matching piece", () => {
		expect(cleanLook(LOOK, isKnownPiece)).toEqual(LOOK);
	});

	test("drops pieces that do not exist or sit in the wrong slot", () => {
		const raw = {
			...LOOK,
			pieces: { banner: "frame-ring", frame: "frame-ring", nameplate: "gone" },
		};
		expect(cleanLook(raw, isKnownPiece)?.pieces).toEqual({
			frame: "frame-ring",
		});
	});

	test("refuses a colour that is not a colour", () => {
		const day = { ...LOOK.day, page: "red;background:url(//x)" };
		expect(cleanLook({ ...LOOK, day }, isKnownPiece)).toBeUndefined();
	});

	test("takes a picture only from our own uploads, under its own id", () => {
		const good = picture(`https://media.example.test/uploads/${UPLOAD}.webp`);
		expect(cleanLook({ ...LOOK, scene: good }, isKnownPiece)?.scene).toEqual(
			good
		);
		for (const url of [
			`https://media.example.test/uploads/${"f".repeat(32)}.webp`,
			`https://evil.test/x.webp?/uploads/${UPLOAD}.webp`,
			`javascript:alert(1)//uploads/${UPLOAD}.webp`,
			`https://media.example.test/uploads/${UPLOAD}.webp") red`,
		]) {
			expect(
				cleanLook({ ...LOOK, scene: picture(url) }, isKnownPiece)
			).toBeUndefined();
		}
	});

	test("keeps fonts, and leaves out what cannot be drawn", () => {
		const head = { id: "bangers", size: 120, spacing: 4, weight: 400 };
		const text = { id: "site", size: 100, spacing: 0, weight: 500 };
		const fonts = { head, text };
		expect(cleanLook({ ...LOOK, fonts }, isKnownPiece)?.fonts).toEqual(fonts);
		for (const bad of [
			{ ...text, id: 'x"; } body { display: none' },
			{ ...text, size: 400 },
			{ ...text, spacing: 0.5 },
			{ ...text, weight: "bold" },
			null,
		]) {
			const look = { ...LOOK, fonts: { head, text: bad } };
			expect(cleanLook(look, isKnownPiece)?.fonts).toEqual({ head });
		}
	});

	test("a design from before the fonts stays as it was", () => {
		for (const raw of [LOOK, { ...LOOK, fonts: {} }]) {
			expect(JSON.stringify(cleanLook(raw, isKnownPiece))).toBe(
				JSON.stringify(cleanLook(LOOK, isKnownPiece))
			);
		}
		expect(cleanLook(LOOK, isKnownPiece)).not.toHaveProperty("fonts");
	});

	test("keeps the extra colours, the finish and the effects", () => {
		const look: ThemeLook = {
			...LOOK,
			day: { ...LOOK.day, border: "#112233", link: "#334455" },
			effects: [RAIN, { ...RAIN, color: "#ffffff", id: "ghosts" }],
			finish: {
				blur: 4,
				dark: 20,
				depth: 0,
				pattern: { amount: 20, color: "#000000", id: "dots", size: 100 },
				tint: { amount: 30, color: "#ff0000" },
			},
			scene: { id: "alps", kind: "drawn" },
		};
		expect(cleanLook(look, isKnownPiece)).toEqual(look);
		const blend = { from: "#000000", mid: ["#ff0000"], to: "#ffffff" };
		const scene = { angle: 90, day: blend, kind: "blend", night: blend };
		expect(cleanLook({ ...LOOK, scene }, isKnownPiece)?.scene).toEqual(
			scene as ThemeLook["scene"]
		);
	});

	test("what cannot be drawn is left out, the look stays", () => {
		const raw = {
			...LOOK,
			day: { ...LOOK.day, link: "red;}" },
			effects: [
				{ ...RAIN, amount: 900 },
				{ ...RAIN, id: "../x" },
			],
			finish: { blur: 0, dark: 0, pattern: { id: "dots" }, tint: "red" },
		};
		expect(JSON.stringify(cleanLook(raw, isKnownPiece))).toBe(
			JSON.stringify(cleanLook(LOOK, isKnownPiece))
		);
		expect(cleanFinish({ blur: 400, depth: 10 })).toEqual({ depth: 10 });
	});

	test("each effect moves once, and no more than two of them", () => {
		const ids = (...list: string[]) =>
			cleanEffects(list.map((id) => ({ ...RAIN, id })))?.map(({ id }) => id);
		expect(ids("rain", "rain", "ghosts", "coins")).toEqual(["rain", "ghosts"]);
		expect(ids()).toBeUndefined();
	});

	test("an unknown scene is no look; the plain blend always is", () => {
		const scene = { id: "nowhere", kind: "ready" };
		expect(cleanLook({ ...LOOK, scene }, isKnownPiece)).toBeUndefined();
		const plain = { ...LOOK, scene: plainScene(LOOK) };
		expect(cleanLook(plain, isKnownPiece)).toEqual(plain);
	});
});

describe("the theme slot", () => {
	const own = { id: "65a000000000000000000001", look: LOOK };

	test("holds a design only with its look", () => {
		expect(cleanLoadout({ own, theme: OWN_THEME_ID })).toEqual({
			own,
			theme: OWN_THEME_ID,
		});
		expect(cleanLoadout({ theme: OWN_THEME_ID })).toEqual({});
		expect(cleanLoadout({ own, theme: "theme-titan" })).toEqual({
			theme: "theme-titan",
		});
	});

	test("a piece goes on top, and another theme takes its place", () => {
		const worn = cleanLoadout({ own, theme: OWN_THEME_ID });
		expect(wearFlair(worn, "frame", "frame-laurel").themeOver).toEqual([
			"frame",
		]);
		expect(wearFlair(worn, "theme", "theme-titan")).toEqual({
			theme: "theme-titan",
		});
		expect(wearFlair(worn, "theme", null)).toEqual({});
	});

	test("the website holds a design of its own (#1947)", () => {
		const siteOwn = { ...own, id: "65a000000000000000000002" };
		const site = { siteOwn, siteTheme: OWN_SITE_THEME_ITEM };
		const both = cleanLoadout({ own, theme: OWN_THEME_ID, ...site });
		expect(both).toEqual({ own, theme: OWN_THEME_ID, ...site });
		expect(cleanLoadout({ siteTheme: OWN_SITE_THEME_ITEM })).toEqual({});
		expect(cleanLoadout({ siteOwn, siteTheme: "site-mann-co" })).toEqual({
			siteTheme: "site-mann-co",
		});
		// Another theme there, or none, leaves the profile as it is.
		expect(wearFlair(both, "siteTheme", "site-mann-co")).toEqual({
			own,
			siteTheme: "site-mann-co",
			theme: OWN_THEME_ID,
		});
		expect(wearFlair(both, "siteTheme", null)).toEqual({
			own,
			theme: OWN_THEME_ID,
		});
		expect(wearFlair(both, "theme", null)).toEqual(site);
	});
});

describe("schemas", () => {
	test("a request names a font of the list", () => {
		const { url: _url, ...scene } = picture("") as Extract<
			ThemeLook["scene"],
			{ kind: "picture" }
		>;
		const sent = (id: string) =>
			themeLookInputSchema.safeParse({
				...LOOK,
				fonts: { head: { id, size: 100, spacing: 0, weight: 400 } },
				scene,
			}).success;
		expect(["bangers", "site", "comic-sans"].map(sent)).toEqual([
			true,
			true,
			false,
		]);
	});

	test("a request names a scene, a pattern and an effect of the lists", () => {
		const pattern = { amount: 20, color: "#000000", id: "dots", size: 100 };
		const sent = (part: object) =>
			themeLookInputSchema.safeParse({ ...LOOK, ...part }).success;
		expect(sent({ scene: { id: "alps", kind: "drawn" } })).toBe(true);
		expect(sent({ scene: { id: "nowhere", kind: "drawn" } })).toBe(false);
		expect(sent({ finish: { pattern } })).toBe(true);
		expect(sent({ finish: { pattern: { ...pattern, id: "plaid" } } })).toBe(
			false
		);
		expect(sent({ effects: [RAIN] })).toBe(true);
		expect(sent({ effects: [{ ...RAIN, id: "frogs" }] })).toBe(false);
		expect(sent({ effects: [RAIN, RAIN, RAIN] })).toBe(false);
	});

	test("an answer has the picture's address, a request never does", () => {
		const url = `https://media.example.test/uploads/${UPLOAD}.webp`;
		const look = { ...LOOK, scene: picture(url) };
		expect(themeLookSchema.parse(look)).toEqual(look);
		expect(themeLookInputSchema.parse(look).scene).not.toHaveProperty("url");
	});
});

test("every ready-made scene has its own picture", () => {
	const paths = READY_SCENES.map((scene) => readyScenePath(scene));
	expect(new Set(paths).size).toBe(READY_SCENES.length);
	expect(paths[0]).toBe("/servers/menu/2fort-1920.webp");
});

test("the lists hold what #1835 asks for, and each id can be stored", () => {
	expect(READY_SCENE_COUNT).toBeGreaterThanOrEqual(40);
	expect(THEME_EFFECTS.length).toBeGreaterThanOrEqual(20);
	for (const list of [DRAWN_SCENES, THEME_PATTERNS, THEME_EFFECTS]) {
		expect(new Set(list.map(({ id }) => id)).size).toBe(list.length);
	}
	for (const { id, name } of DRAWN_SCENES) {
		const look = { ...LOOK, scene: { id, kind: "drawn" } };
		expect(cleanLook(look, isKnownPiece)?.scene, name).toEqual({
			id,
			kind: "drawn",
		});
	}
	for (const item of THEME_EFFECTS) {
		const effect = freshEffect(item);
		expect(cleanEffects([effect]), item.name).toEqual([effect]);
	}
	const groups = new Set<string>(DRAWN_SCENES.map(({ group }) => group));
	expect(
		THEME_SCENE_GROUPS.filter(({ id }) => id !== "menu" && !groups.has(id))
	).toEqual([]);
});

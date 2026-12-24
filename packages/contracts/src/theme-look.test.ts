import { describe, expect, test } from "bun:test";

import { cleanLoadout, isKnownPiece, wearFlair } from "./flair-catalog";
import {
	cleanLook,
	OWN_THEME_ID,
	plainScene,
	READY_SCENES,
	readyScenePath,
	type ThemeLook,
} from "./theme-look";
import { themeLookInputSchema, themeLookSchema } from "./theme-look-schemas";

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

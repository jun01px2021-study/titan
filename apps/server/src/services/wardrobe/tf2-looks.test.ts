// The full list of TF2 looks: every effect, the taunts and stances the figure
// can do and for which classes, no second item for what an older one shows,
// and new game data showing up by itself.
import { describe, expect, test } from "bun:test";
import { UNUSUAL_EFFECTS } from "@hype/contracts/unusual-effect-list";
import { WARDROBE } from "@hype/contracts/wardrobe-catalog";
import { CLASSIC_EFFECTS } from "@hype/contracts/wardrobe-tf2";

import {
	Tf2CatalogUnavailable,
	type Tf2JsonSource,
} from "../tf2/catalog/json-source";
import { LOOK_FILES } from "./testing/looks";
import { createTf2Looks } from "./tf2-looks";

const files = { ...LOOK_FILES };
const source = (from: Readonly<Record<string, unknown>> = files) =>
	({
		configured: true,
		load: (name) =>
			name in from
				? Promise.resolve(from[name])
				: Promise.reject(new Tf2CatalogUnavailable(`no ${name}`)),
	}) satisfies Tf2JsonSource;

const looks = createTf2Looks(source());
const named = async (kind: string) =>
	(await looks.list())
		.filter((item) => item.kind === kind)
		.map(({ classes, id, name }) => [id, name, classes ?? "all"]);

describe("the full list", () => {
	test("has every Unusual effect once", async () => {
		const effects = await named("unusual");
		expect(effects.length + Object.keys(CLASSIC_EFFECTS).length).toBe(
			UNUSUAL_EFFECTS.length
		);
		expect(await looks.find("unusual-3001")).toMatchObject({
			group: "taunt",
			kind: "unusual",
		});
	});

	test("has the taunts a class has the animation of, for those classes", async () => {
		expect(await named("taunt")).toEqual([
			["taunt-463", "The Schadenfreude", "all"],
			["taunt-30615", "The Box Trot", ["spy"]],
			["taunt-31519", "Bear Hug", ["heavy"]],
		]);
	});

	test("has the stances: shared ones once, a class's own weapon by its name", async () => {
		const stances = await named("stance");
		const guns = expect.not.arrayContaining(["spy"]);
		expect(stances).toEqual([
			["stance-taunt-463", "The Schadenfreude Pose", "all"],
			["stance-taunt-30615", "The Box Trot Pose", ["spy"]],
			["stance-stand_secondary", "Secondary Stand", "all"],
			["stance-stand_melee_allclass", "All-Class Melee Stand", "all"],
			["stance-winner", "Winner Pose", "all"],
			["stance-stand_primary", "Primary Stand", guns],
			["stance-stand_item1-scout", "Bonk! Atomic Punch Stand", ["scout"]],
			["stance-stand_item1-heavy", "Sandvich Stand", ["heavy"]],
		]);
	});

	test("no id twice, and none of the older items", async () => {
		const ids = [...WARDROBE, ...(await looks.list())].map(({ id }) => id);
		expect(new Set(ids).size).toBe(ids.length);
	});
});

describe("find", () => {
	test("nothing for an id TF2 does not have", async () => {
		const ids = [
			"unusual-99999",
			"taunt-1172",
			"stance-99",
			"stance-run_melee",
		];
		expect(await Promise.all(ids.map(looks.find))).toEqual(
			ids.map(() => undefined)
		);
	});

	test("a taunt's own picture, else one the site draws", async () => {
		expect((await looks.find("taunt-463"))?.image).toStartWith("https://");
		expect((await looks.find("taunt-30615"))?.image).toBe(
			"/site-look/taunt-30615"
		);
	});
});

describe("game data", () => {
	test("a new taunt is in the list with the next read", async () => {
		const live: Record<string, unknown> = { ...files };
		const updated = createTf2Looks(source(live));
		expect(await updated.find("taunt-1118")).toBeUndefined();
		live["taunts.json"] = {
			items: {
				"1118": { classes: ["scout"], name: "Taunt: Conga", picture: null },
			},
			v: 1,
		};
		live["anims/scout.json"] = {
			clips: [{ category: "taunt", name: "conga", title: "Conga" }],
		};
		expect(await updated.find("taunt-1118")).toMatchObject({
			classes: ["scout"],
			name: "Conga",
		});
	});

	test("while it can't be read, the effects are still there", async () => {
		const none = createTf2Looks(source({}));
		const items = await none.list();
		expect(items.length).toBeGreaterThan(500);
		expect(items.every(({ kind }) => kind === "unusual")).toBe(true);
		await expect(none.find("taunt-463")).rejects.toBeInstanceOf(
			Tf2CatalogUnavailable
		);
	});
});

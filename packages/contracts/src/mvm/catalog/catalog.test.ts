import { describe, expect, test } from "bun:test";
import {
	ATTRIBUTES,
	attributeFit,
	attributeInfo,
	attributeSays,
} from "./attributes";
import { CONDITIONS, conditionInfo, conditionText } from "./conditions";
import {
	ANY_BLOCK,
	ANY_NAME,
	blockKeys,
	KEY_BLOCKS,
	KEY_TYPES,
	keyInfo,
} from "./keys";
import { near, search, searchIndex, stem } from "./search";
import { wikiPage } from "./wiki";

const KINDS = "color cond item number particle share switch text times";

const attributes = searchIndex(ATTRIBUTES, (info) => info);
const conditions = searchIndex(CONDITIONS, conditionText);
const anyRobot = { on: [], recent: [] };

const findAttribute = (query: string) =>
	search(attributes, query, {
		boost: (info) => attributeFit(info, anyRobot),
		limit: 5,
	}).map((info) => info.name);
const findCondition = (query: string) =>
	search(conditions, query, { limit: 5 }).map((info) => info.number);

describe("attribute list", () => {
	test("has the whole item schema and what Rafmod adds", () => {
		expect(ATTRIBUTES.filter((info) => !info.rafmod)).toHaveLength(843);
		expect(ATTRIBUTES.filter((info) => info.rafmod)).toHaveLength(389);
	});

	test("every attribute has a control, an icon family and a meaning", () => {
		const kinds = KINDS.split(" ");
		const broken = ATTRIBUTES.filter(
			(info) => !(kinds.includes(info.kind) && info.group && info.means)
		);
		expect(broken).toEqual([]);
	});

	test("says a value in words", () => {
		const says = (name: string, value: string) => {
			const info = attributeInfo(name);
			return info ? attributeSays(info, value) : null;
		};
		expect(says("damage bonus", "1.5")).toBe("+50% damage");
		expect(says("DAMAGE BONUS", "1")).toBe("No change");
		expect(says("max health additive bonus", "-20")).toBe("−20 max health");
		expect(says("damage bonus", "")).toBe("");
	});
});

describe("attribute search", () => {
	test("finds plain words", () => {
		expect(findAttribute("faster shooting")[0]).toBe("fire rate bonus");
		expect(findAttribute("more damage")[0]).toBe("damage bonus");
		expect(findAttribute("reload faster")[0]).toBe("faster reload rate");
		expect(findAttribute("dont carry bomb")[0]).toBe(
			"cannot pick up intelligence"
		);
		expect(findAttribute("explosion radius")).toContain(
			"Blast radius increased"
		);
	});

	test("finds internal names", () => {
		for (const name of ["fire rate bonus", "head scale", "heal on kill"]) {
			expect(findAttribute(name)[0]).toBe(name);
		}
		expect(findAttribute("SRifle Charge")).toContain(
			"SRifle Charge rate increased"
		);
	});

	test("forgives typos", () => {
		expect(findAttribute("damge bonus")[0]).toBe("damage bonus");
		expect(findAttribute("ammo regn")[0]).toBe("ammo regen");
		expect(findAttribute("fall damge")).toContain("cancel falling damage");
	});

	test("lifts what suits the weapon", () => {
		const forRockets = search(attributes, "speed", {
			boost: (info) => attributeFit(info, { on: ["rocket"], recent: [] }),
			limit: 200,
		});
		const first = forRockets.findIndex((info) => info.for.includes("rocket"));
		const other = forRockets.findIndex((info) => info.for.includes("minigun"));
		expect(first).toBeGreaterThanOrEqual(0);
		expect(other === -1 || first < other).toBe(true);
	});

	test("puts the weapon at hand before the others of its class", () => {
		const on = ["soldier", "rocket", "shotgun", "banner"];
		const second = ["secondary", "shotgun", "banner"];
		const rockets = ATTRIBUTES.filter(
			(info) =>
				info.for.includes("rocket") &&
				!info.for.some((name) => second.includes(name))
		);
		const fits = (weapon: string[]) =>
			rockets.map((info) => attributeFit(info, { on, recent: [], weapon }));
		const own = fits(["primary", "rocket"]);
		const others = fits(second);
		expect(own.length).toBeGreaterThan(0);
		expect(own.every((fit, at) => fit > (others[at] ?? fit))).toBe(true);
	});
});

describe("conditions", () => {
	test("has every number once, without a gap", () => {
		const numbers = CONDITIONS.map((info) => info.number).sort((a, b) => a - b);
		expect(numbers).toEqual(numbers.map((_, i) => i));
	});

	test("finds them by name, number, plain words and typos", () => {
		expect(findCondition("TF_COND_CRITBOOSTED")[0]).toBe(11);
		expect(findCondition("57")[0]).toBe(57);
		expect(findCondition("speed boost")[0]).toBe(32);
		expect(findCondition("invincible")).toContain(5);
		expect(findCondition("invisable")).toContain(4);
	});

	test("reads both ways a mission writes one", () => {
		expect(conditionInfo("5")?.name).toBe("TF_COND_INVULNERABLE");
		expect(conditionInfo("tf_cond_invulnerable")?.number).toBe(5);
		expect(conditionInfo("")).toBeNull();
	});
});

describe("key list", () => {
	const all = KEY_BLOCKS.flatMap((block) =>
		blockKeys(block).map((info) => ({ ...info, at: `${block}.${info.key}` }))
	);

	test("every key has a control, a label and a meaning", () => {
		const types: readonly string[] = KEY_TYPES;
		const broken = all.filter(
			(info) =>
				!(types.includes(info.type) && info.group && info.label && info.means)
		);
		expect(broken.map((info) => info.at)).toEqual([]);
	});

	test("every block a key opens has its own list", () => {
		const missing = all.filter(
			(info) => info.block && !KEY_BLOCKS.includes(info.block)
		);
		expect(missing.map((info) => info.at)).toEqual([]);
	});

	test("a block that can be one word says how it is set", () => {
		const types: readonly string[] = KEY_TYPES;
		const broken = all.filter(
			({ alone }) => alone !== undefined && !types.includes(alone)
		);
		expect(broken.map((info) => info.at)).toEqual([]);
		expect(keyInfo("bot", "SpawnTemplate")).toMatchObject({
			alone: "pointTemplate",
			block: "spawnTemplate",
			many: true,
		});
		expect(keyInfo("schedule", "ExtraLoadoutItems")?.alone).toBeUndefined();
	});

	test("a weapon in a weapon is told from an attribute", () => {
		expect(keyInfo("customWeapon", ANY_NAME)?.type).toBe("attribute");
		expect(keyInfo("customWeapon", ANY_BLOCK)?.block).toBe("customWeapon");
	});

	test("the parts a map object can have are a list to pick from", () => {
		const parts = keyInfo("templateEntity", "$modules");
		expect(parts?.type).toBe("several");
		expect(parts?.choices?.map(({ value }) => value).toSorted()).toEqual([
			"aimfollow",
			"fakeparent",
			"forwardvelocity",
			"rotator",
		]);
	});

	test("a block Rafmod adds to has a wiki page, and no other", () => {
		const wrong = KEY_BLOCKS.filter(
			(block) =>
				(wikiPage(block) !== null) !==
				blockKeys(block).some((info) => info.rafmod)
		);
		expect(wrong).toEqual([]);
		expect(wikiPage("bot")).toBe("https://sigwiki.potato.tf/index.php/TFBot");
	});

	test("a stock choice shows what Rafmod adds to it", () => {
		for (const block of ["bot", "event"]) {
			const choices = keyInfo(block, "WeaponRestrictions")?.choices ?? [];
			expect(choices.filter((c) => c.rafmod).map((c) => c.value)).toEqual([
				"PDAOnly",
				"BuildingOnly",
			]);
		}
	});

	test("an event setup has Rafmod's robot keys but for the robot's own", () => {
		expect(keyInfo("event", "AddCond")).toEqual(keyInfo("bot", "AddCond"));
		expect(keyInfo("event", "FireWeapon")?.rafmod).toBe(true);
		expect(keyInfo("event", "Skill")?.rafmod).toBe(false);
		expect(keyInfo("event", "SpawnTemplate")).toBeNull();
	});

	test("marks Rafmod's keys and only those", () => {
		expect(keyInfo("bot", "Health")?.rafmod).toBe(false);
		expect(keyInfo("bot", "addcond")?.rafmod).toBe(true);
		expect(keyInfo("waveSpawn", "WaitForAllDead")?.rafmod).toBe(false);
		expect(keyInfo("schedule", "PointTemplates")?.rafmod).toBe(true);
	});
});

describe("words", () => {
	test("meet without their endings", () => {
		expect(stem("shooting")).toBe(stem("shoots"));
		expect(stem("bigger")).toBe("big");
		expect(near("invisable", "invisible", 1)).toBe(true);
		expect(near("crit", "cloak", 1)).toBe(false);
	});
});

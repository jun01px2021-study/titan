// Function formats per staff item kind, without the database: every kind's
// good and bad values, nothing unknown accepted, and the kind picker's
// composed function.
import { describe, expect, test } from "bun:test";

import {
	composeItemFunction,
	ITEM_KIND_IDS,
	ITEM_KINDS,
	itemKindGroupOf,
	itemKindOf,
	parseItemFunction,
} from "@hype/contracts/staff-item-kinds";
import { CONSUMABLE_FUNCTIONS } from "@hype/game-contract";

import { SEASONAL_CHESTS } from "../catalog";
import {
	CHEST_FUNCTIONS,
	ITEM_FUNCTION_PATTERNS,
	unknownFunctionReason,
} from "./function-patterns";
import { buildFunction, type EditFlags, functionProblem } from "./rules";
import { ALL_CONFIRMED, attempt, BASE, codeOf } from "./rules.fixtures";

describe("function formats per kind", () => {
	const GOOD: Record<string, string[]> = {
		afkSprite: ["Sandvich", "Classic_Outline"],
		backbling: ["traffic_cone", "lantern"],
		battleCall: ["1400", "my_call-2"],
		buildingTitle: ["E7B53B", "7a1515"],
		chargeReaction: ["w1a2b3c4d"],
		chatDye: ["99CCFF", "99ccff"],
		chest: ["Chest", "Chest_Halloween2017"],
		consumable: ["Item_Nuke", "Item_StackOfChests"],
		deathCry: ["1395"],
		deathRagdoll: ["Burning", "Random"],
		dispenserTheme: ["2040,184", "theme_a,92.5"],
		emote: ["kappa"],
		entranceTheme: ["ship_horn", "champion"],
		expPack: ["Item_EXPPack1000"],
		giftCard: ["Item_Gift10", "Item_Gift1000"],
		medicCry: ["749"],
		mentionSound: ["wood_knock"],
		miniHat: ["ghostly_gibus", "max_head"],
		nameDye: ["B8383B,5885A2"],
		nameTag: ["E7B53B"],
		other: ["Item_Refund", "Item_GiftPlus", "Chest_SupplyDrop_Fragment"],
		paintCan: ["titan-teal", "custom", "4FE3D0", "sweep 7 4FE3D0 B48CFF"],
		petEgg: ["PetEgg_common", "PetEgg_mythic"],
		petFood: ["PetFood_sandvich", "PetFood_robo_sandvich"],
		petTitle: ["E7B53B", "7a1515"],
		rem: ["2101"],
		roundMusic: ["more_gun", "medic"],
		roundStartMusic: ["fortress_reel", "conga"],
		saySound: ["nope", "whats_the_matter"],
		spawnMusic: ["xmas_jingle_bells,77.14", "theme_a,92.5"],
		spraySound: ["banana_slip"],
		taunt: ["floss"],
		tauntReaction: ["1650"],
		title: ["E7B53B", "7a1515"],
		trail: ["materials/sprites/trails/rainbow.vmt"],
		uberchargeReaction: ["1701"],
		upgradeMusic: ["tf_music_upgrade_machine,60.43", "theme_a,92.5"],
	};
	const BAD: Record<string, string[]> = {
		afkSprite: ["sandvich", "Moonwalk"],
		backbling: ["Lantern", "lantern.mdl"],
		battleCall: ["../../etc/passwd", "a b", "x".repeat(65)],
		buildingTitle: ["red", "#E7B53B", "E7B53B|Sentry"],
		chargeReaction: ["a/b"],
		chatDye: ["#99CCFF", "99CCF", "GGGGGG"],
		chest: ["Chest_Made_Up", "chest"],
		consumable: ["Item_NotARealThing", "item_nuke"],
		deathCry: ["a/b"],
		deathRagdoll: ["burning", "Confetti"],
		dispenserTheme: ["2040", "2040,", "2040,abc", ",12"],
		emote: ["kappa.vmt"],
		entranceTheme: ["Ship Horn", "banana_slip"],
		expPack: ["Item_EXPPack0", "Item_EXPPack", "Item_EXPPack2000000"],
		giftCard: ["Item_Gift0", "Item_Gift-5", "Item_Gift1001", "Item_Gift99999"],
		medicCry: ["a.mp3"],
		mentionSound: ["free_discord", "wood knock"],
		miniHat: ["Ghostly Gibus", "ghostly_gibus.mdl"],
		nameDye: ["B8383B", "B8383B,5885A", "B8383B;5885A2"],
		nameTag: ["red", "#E7B53B"],
		other: ["Item_Anything", "DROP TABLE"],
		paintCan: ["no-such-paint", "#4FE3D0", "sweep 7 4FE3D0"],
		petEgg: ["PetEgg_gold", "rare", "PetEgg_"],
		petFood: ["PetFood_pizza", "sandvich", "PetFood_bread2"],
		petTitle: ["red", "#E7B53B", "E7B53B|Rex"],
		rem: ["a b"],
		roundMusic: ["More Gun", "conga"],
		roundStartMusic: ["fortress reel", "medic"],
		saySound: ["a b", "*horn*"],
		spawnMusic: ["xmas_jingle_bells", "a b,12", ",12"],
		spraySound: ["ship_horn", "a b"],
		taunt: ["Floss", "gangnam"],
		tauntReaction: ["x y"],
		title: ["red", "#E7B53B", "E7B53B|Admin"],
		trail: ["materials/../secret.vmt", "trail.png", "a b.vmt"],
		uberchargeReaction: ["%s"],
		upgradeMusic: ["tf_music_upgrade_machine", "a b,12", ",12"],
	};

	test("the table has one row per kind", () => {
		expect(ITEM_FUNCTION_PATTERNS.map((p) => p.kind)).toEqual([
			...ITEM_KIND_IDS,
		]);
		expect(ITEM_KINDS.map((k) => k.id)).toEqual([...ITEM_KIND_IDS]);
	});

	test("the fixed lists come from the game contract and the chest table", () => {
		const row = (kind: string) =>
			ITEM_FUNCTION_PATTERNS.find((p) => p.kind === kind);
		expect(row("consumable")?.values).toEqual([...CONSUMABLE_FUNCTIONS]);
		expect(CHEST_FUNCTIONS).toContain("Chest");
		expect(CHEST_FUNCTIONS).toContain("Chest_TimeCapsule");
		for (const fn of Object.keys(SEASONAL_CHESTS)) {
			expect(CHEST_FUNCTIONS).toContain(fn);
		}
	});

	for (const kind of ITEM_KIND_IDS) {
		test(`${kind}: known functions pass, anything else has a plain reason`, () => {
			expect(unknownFunctionReason(kind, "")).toBeNull();
			for (const fn of GOOD[kind] ?? []) {
				expect([fn, unknownFunctionReason(kind, fn)]).toEqual([fn, null]);
			}
			expect((BAD[kind] ?? []).length).toBeGreaterThan(0);
			for (const fn of BAD[kind] ?? []) {
				expect(typeof unknownFunctionReason(kind, fn)).toBe("string");
			}
		});
	}

	test("there is no way to store a function the registry cannot read", () => {
		const set = { function: "Item_HandledByMyPlugin" };
		expect(codeOf(() => attempt({ set }))).toBe("400 ITEM_FUNCTION_UNKNOWN");
		const flags = {
			...ALL_CONFIRMED,
			allowUnknownFunction: true,
		} as EditFlags;
		expect(codeOf(() => attempt({ flags, set }))).toBe(
			"400 ITEM_FUNCTION_UNKNOWN"
		);
	});

	test("a function must sit on a type it works on", () => {
		expect(functionProblem("Miscellaneous", "Item_Gift10")).toBeNull();
		expect(functionProblem("Battle Call", "Item_Gift10")).toContain(
			"gift card"
		);
		expect(functionProblem("Battle Call", "1400")).toBeNull();
		expect(functionProblem("Limited Name Tag", "E7B53B")).toBeNull();
		expect(functionProblem("Chat Dye", "B8383B,5885A2")).not.toBeNull();
		expect(functionProblem("Pet Food", "PetFood_steak")).toBeNull();
		expect(functionProblem("Pet Egg", "")).toBeNull();
		expect(functionProblem("Pet Egg", "PetEgg_epic")).toBeNull();
		expect(functionProblem("Pet Egg", "PetFood_steak")).not.toBeNull();
		expect(functionProblem("Passive", "anything")).not.toBeNull();
		expect(functionProblem("Passive", "")).toBeNull();
	});

	test("a text item takes a colour and a text by its own rules (#1630)", () => {
		expect(functionProblem("Chat Bubble", "#FFFFFF|need a hand")).toBeNull();
		expect(functionProblem("Limited Hud Title", "#FFFFFF|Demo")).toBeNull();
		expect(functionProblem("Chat Bubble", "#FFFFFF|")).not.toBeNull();
		expect(functionProblem("Chat Bubble", "need a hand")).not.toBeNull();
		expect(functionProblem("Hud Title", "Item_Refund")).not.toBeNull();
	});

	test("an untouched odd function of an old item does not block other edits", () => {
		const before = { ...BASE, function: "Legacy_Weird", type: "Passive" };
		expect(codeOf(() => attempt({ before, set: { price: 900 } }))).toBe("ok");
		expect(codeOf(() => attempt({ before, set: { type: "Badge" } }))).toBe(
			"400 ITEM_FUNCTION_UNKNOWN"
		);
	});

	test("the server writes the function from the kind picker's choice", () => {
		expect(buildFunction({ color: "#e7b53b", kind: "nameTag" })).toBe("E7B53B");
		expect(
			buildFunction({ blu: "5885a2", kind: "nameDye", red: "b8383b" })
		).toBe("B8383B,5885A2");
		expect(
			buildFunction({ kind: "dispenserTheme", name: "2040", seconds: 184 })
		).toBe("2040,184");
		expect(buildFunction({ amount: 10, kind: "giftCard" })).toBe("Item_Gift10");
		expect(buildFunction({ amount: 500, kind: "expPack" })).toBe(
			"Item_EXPPack500"
		);
		expect(buildFunction({ kind: "consumable", name: "Item_Nuke" })).toBe(
			"Item_Nuke"
		);
		expect(
			codeOf(() => buildFunction({ kind: "notAKind" as "other", name: "x" }))
		).toBe("400 ITEM_KIND_UNKNOWN");
	});

	test("compose and parse agree, and RED comes first in a name dye", () => {
		const fn = composeItemFunction("nameDye", { blu: "0000FF", red: "FF0000" });
		expect(fn).toBe("FF0000,0000FF");
		expect(parseItemFunction("nameDye", fn)).toEqual({
			blu: "0000FF",
			red: "FF0000",
		});
		expect(parseItemFunction("dispenserTheme", "2040,184")).toEqual({
			name: "2040",
			seconds: 184,
		});
		expect(parseItemFunction("giftCard", "Item_Gift25")).toEqual({
			amount: 25,
		});
	});

	test("kind and group are derived from the function first, then the type", () => {
		expect(itemKindOf("Miscellaneous", "Item_Gift10")).toBe("giftCard");
		expect(itemKindOf("Miscellaneous", "Item_GiftPlus")).toBe("other");
		expect(itemKindOf("Chest", "Chest")).toBe("chest");
		expect(itemKindOf("Consumable", "Item_StackOfChests")).toBe("consumable");
		expect(itemKindOf("Signature Name Tag", "")).toBe("nameTag");
		expect(itemKindGroupOf("Miscellaneous", "Item_GiftPlus")).toBe("currency");
		expect(itemKindGroupOf("Miscellaneous", "Item_Refund")).toBe("currency");
		expect(itemKindGroupOf("Miscellaneous", "Chest_SupplyDrop_Fragment")).toBe(
			"other"
		);
		expect(itemKindGroupOf("Charge Reaction", "x")).toBe("sound");
		expect(itemKindGroupOf("Badge", "")).toBe("cosmetic");
	});
});

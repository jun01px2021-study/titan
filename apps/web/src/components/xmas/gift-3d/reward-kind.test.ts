import { describe, expect, test } from "bun:test";
import type { SantaParcelItem } from "@hype/contracts/secret-santa";

import {
	adventReward,
	modelCandidates,
	rewardKey,
	santaReward,
	tf2ModelOf,
} from "./reward-kind";

const BAT_ICON =
	"/assets/tf/icons/backpack/weapons/c_models/c_bat/c_bat_large.webp";

function santaItem(over: Partial<SantaParcelItem>): SantaParcelItem {
	return {
		id: "copy-1",
		image: "/items/titan-hat.webp",
		itemId: "item-1",
		name: "Snow Cap",
		quality: "Unique",
		type: "Cosmetic",
		valueCents: 100,
		...over,
	};
}

describe("tf2ModelOf", () => {
	test("a raw backpack icon gives the model path", () => {
		expect(tf2ModelOf("backpack/player/items/scout/scout_beanie")).toBe(
			"player/items/scout/scout_beanie"
		);
	});

	test("a served icon drops the base, _large and the extension", () => {
		expect(tf2ModelOf(BAT_ICON)).toBe("weapons/c_models/c_bat/c_bat");
		expect(tf2ModelOf(`${BAT_ICON}?v=2`)).toBe("weapons/c_models/c_bat/c_bat");
	});

	test("backslashes read as slashes", () => {
		expect(tf2ModelOf("backpack\\player\\items\\all_class\\hat")).toBe(
			"player/items/all_class/hat"
		);
	});

	test("titan art and bare names have no model", () => {
		expect(tf2ModelOf("/items/titan-hat.webp")).toBeNull();
		expect(tf2ModelOf("backpack/crafting_item")).toBeNull();
		expect(tf2ModelOf("")).toBeNull();
		expect(tf2ModelOf(null)).toBeNull();
		expect(tf2ModelOf(undefined)).toBeNull();
	});
});

describe("modelCandidates", () => {
	test("the path, then the weapon folder form", () => {
		expect(modelCandidates("weapons/c_models/c_bat")).toEqual([
			"weapons/c_models/c_bat",
			"weapons/c_models/c_bat/c_bat",
		]);
	});

	test("an empty path is tried once", () => {
		expect(modelCandidates("")).toEqual([""]);
	});
});

describe("adventReward", () => {
	const item = {
		chest: false,
		description: "",
		image: BAT_ICON,
		itemId: "i1",
		kind: "item" as const,
		name: "Bat",
		quality: "Unique",
		quantity: 1,
	};

	test("a TF2 item is its model", () => {
		expect(adventReward(item)).toEqual({
			image: BAT_ICON,
			kind: "model",
			model: "weapons/c_models/c_bat/c_bat",
			name: "Bat",
			quality: "Unique",
		});
	});

	test("a titan item is its art on a card", () => {
		expect(adventReward({ ...item, image: "/items/titan-hat.webp" })).toEqual({
			image: "/items/titan-hat.webp",
			kind: "card",
			mark: "item",
			name: "Bat",
			quality: "Unique",
		});
	});

	test("a chest is always a card, even with backpack art", () => {
		const reward = adventReward({ ...item, chest: true });
		expect(reward.kind).toBe("card");
		expect(reward.kind === "card" && reward.mark).toBe("chest");
	});

	test("a flair is a card with no art", () => {
		expect(
			adventReward({
				blurb: "",
				flairId: "f1",
				flairKind: "Nameplate",
				kind: "flair",
				name: "Frosty",
				quality: "Rare",
			})
		).toEqual({
			image: null,
			kind: "card",
			mark: "flair",
			name: "Frosty",
			quality: "Rare",
		});
	});

	test("currencies and Plus are tokens", () => {
		for (const kind of ["credits", "gems", "luckycoins", "plus"] as const) {
			expect(adventReward({ amount: 5, kind })).toEqual({
				kind: "token",
				token: kind,
			});
		}
	});
});

describe("santaReward", () => {
	test("a TF2 item rises as its model", () => {
		expect(santaReward(santaItem({ image: BAT_ICON })).kind).toBe("model");
	});

	test("a chest and a titan item are cards", () => {
		const chest = santaReward(santaItem({ image: BAT_ICON, type: "Chest" }));
		expect(chest.kind === "card" && chest.mark).toBe("chest");
		const titan = santaReward(santaItem({}));
		expect(titan.kind === "card" && titan.mark).toBe("item");
	});
});

describe("rewardKey", () => {
	test("nothing has an empty key", () => {
		expect(rewardKey(null)).toBe("");
		expect(rewardKey(undefined)).toBe("");
	});

	test("one key per look", () => {
		const bat = santaReward(santaItem({ image: BAT_ICON }));
		expect(rewardKey(bat)).toBe("model:weapons/c_models/c_bat/c_bat");
		expect(rewardKey({ kind: "token", token: "gems" })).toBe("token:gems");
		expect(rewardKey(santaReward(santaItem({})))).not.toBe(
			rewardKey(santaReward(santaItem({ name: "Other" })))
		);
	});
});

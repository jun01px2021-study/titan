// The heads players already own get the picture of their own model (#1718): a
// dry run only lists them, a run changes them once, and nothing else.
//
// Run: bun test src/services/game/items/head-pictures.test.ts (test env, see BRIEF)
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { StoreItemModel } from "@hype/db";
import { ROBOT_HEAD_ITEM_TYPE } from "@hype/game-contract";

import { clearGameDb, setupGameTests } from "../testing/setup";
import { giveHeadPictures } from "./head-pictures";

const PLAQUE = "art/items/bounty-head.webp";

beforeAll(async () => {
	await setupGameTests(["StoreItem"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

const define = (
	name: string,
	weaponKey: string,
	{ image = PLAQUE, type = ROBOT_HEAD_ITEM_TYPE } = {}
) => StoreItemModel.create({ image, name, quality: "Epic", type, weaponKey });

const pictures = async () =>
	Object.fromEntries(
		(await StoreItemModel.find({}, { image: 1, name: 1 }).lean()).map(
			({ image, name }) => [name, image]
		)
	);

describe("giveHeadPictures", () => {
	test("lists first, then gives each head its own picture, once", async () => {
		await define("Boss", "head:boss:6");
		await define("Buster", "head:buster");
		await define("Picked", "head:robot:1", { image: "art/items/pinata.webp" });
		await define("Trophy", "trophy", { type: "Bounty Head" });
		const before = await pictures();
		const found = [
			{ image: "art/items/robot-head-heavy-giant.webp", name: "Boss" },
			{ image: "art/items/robot-head-buster.webp", name: "Buster" },
		];
		expect(await giveHeadPictures(false)).toEqual(found);
		expect(await pictures()).toEqual(before);
		expect(await giveHeadPictures(true)).toEqual(found);
		expect(await pictures()).toEqual({
			Boss: "art/items/robot-head-heavy-giant.webp",
			Buster: "art/items/robot-head-buster.webp",
			Picked: "art/items/pinata.webp",
			Trophy: PLAQUE,
		});
		expect(await giveHeadPictures(true)).toEqual([]);
	});
});

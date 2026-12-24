// Community titles (#192): only the grant an owner opens makes a copy. Every
// other way to a copy, or to another item with the same words, is refused.
import { describe, expect, test } from "bun:test";
import { COMMUNITY_TITLES } from "@hype/contracts/community-titles";
import { TITLE_ITEM_TYPE } from "@hype/contracts/player-titles";
import { communityTitleKey } from "@hype/contracts/title-keys";
import {
	InventoryItemModel,
	ItemHistoryModel,
	mongoose,
	StoreItemModel,
	TitleGrantModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import {
	makePlayer,
	makeStoreItem,
	setupHistoryDb,
} from "../inventory/history-test-helpers";
import { grantItems, grantItemToMany } from "../inventory/items";
import {
	createStaffItem,
	updateStaffItem,
} from "../inventory/staff-items/mutations";
import { grantTitanium } from "../inventory/titanium";
import { ensureGrant, ensureTitleDefinition } from "./grants";

setupHistoryDb();

const KEY = "community.map-designer";
const NAME = "Title: Map Designer";

const makeTitle = () =>
	ensureTitleDefinition({ color: "9BDD5C", key: KEY, text: "Map Designer" });

const staff = (isRoot: boolean) => ({
	id: String(new mongoose.Types.ObjectId()),
	isRoot,
	name: isRoot ? "root" : "admin",
	role: isRoot ? "root" : "admin",
	steamId: "76561198400000001",
});

/** Nothing was made: no copy, no grant and no history. */
async function expectNoCopies() {
	expect(await InventoryItemModel.countDocuments()).toBe(0);
	expect(await TitleGrantModel.countDocuments()).toBe(0);
	expect(await ItemHistoryModel.countDocuments()).toBe(0);
}

describe("a copy of a community title", () => {
	test("is refused to a drop, a reward, a purchase, a script and Titanium", async () => {
		const { _id } = await makeTitle();
		const player = await makePlayer("player");
		const friend = await makePlayer("friend");
		for (const origin of ["drop", "reward", "shop", "staff"] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one way after the other
			await expect(
				grantItems(player, _id, 1, undefined, { cause: { origin } })
			).rejects.toMatchObject({ code: "ITEM_TITLE_MANAGED" });
		}
		await expect(
			withTransaction((session) =>
				grantItemToMany([player, friend], _id, session, { origin: "reward" })
			)
		).rejects.toMatchObject({ code: "ITEM_TITLE_MANAGED" });
		await expect(
			grantTitanium(
				{ name: "admin", steamId: "76561198400000001", userId: friend.userId },
				player,
				_id
			)
		).rejects.toMatchObject({ code: "ITEM_TITLE_MANAGED" });
		expect(await StoreItemModel.countDocuments()).toBe(1);
		await expectNoCopies();
	});

	test("is not made by a grant without a staff member", async () => {
		await makeTitle();
		const { userId } = await makePlayer("player");
		for (const input of [
			{ source: "contract" },
			{ source: "staff" },
			{ actorId: userId, source: "role-sync" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one way after the other
			const result = await ensureGrant({ ...input, key: KEY, userId });
			expect(result.status).toBe("missing");
		}
		await expectNoCopies();
	});

	test("a plain item in the same grant is not made either", async () => {
		const { _id } = await makeTitle();
		const hat = await makeStoreItem();
		const player = await makePlayer("player");
		await expect(
			withTransaction(async (session) => {
				const cause = { origin: "reward" as const };
				await grantItems(player, hat._id, 1, session, { cause });
				await grantItems(player, _id, 1, session, { cause });
			})
		).rejects.toMatchObject({ code: "ITEM_TITLE_MANAGED" });
		await expectNoCopies();
	});
});

describe("an item with the words of a community title", () => {
	const TITLE = { function: "9BDD5C", type: TITLE_ITEM_TYPE };

	test("cannot be created or renamed to, whatever the case and spaces", async () => {
		await makeTitle();
		await expect(
			createStaffItem(staff(true), {
				...TITLE,
				name: "Title: map  designer",
				reason: "a new title",
			})
		).rejects.toMatchObject({ code: "ITEM_TITLE_COMMUNITY" });
		const own = await makeStoreItem({ ...TITLE, name: "Title: Mapper" });
		await expect(
			updateStaffItem(staff(false), String(own._id), { name: NAME })
		).rejects.toMatchObject({ code: "ITEM_TITLE_COMMUNITY" });
		expect((await StoreItemModel.findById(own._id).lean())?.name).toBe(
			"Title: Mapper"
		);
		expect(await StoreItemModel.countDocuments()).toBe(2);
	});

	test("another name is fine, and so is an item that is no title", async () => {
		await makeTitle();
		const own = await makeStoreItem({ ...TITLE, name: "Title: Mapper" });
		const hat = await makeStoreItem();
		await updateStaffItem(staff(false), String(own._id), {
			name: "Title: Map Maker",
		});
		await updateStaffItem(staff(false), String(hat._id), {
			name: "Map Designer",
		});
		const names = await StoreItemModel.distinct("name");
		expect(names.sort()).toEqual([
			"Map Designer",
			"Title: Map Designer",
			"Title: Map Maker",
		]);
	});
});

test("the six titles of the list have a key each", () => {
	const keys = COMMUNITY_TITLES.map(({ name }) => communityTitleKey(name));
	expect(keys).toEqual([
		"community.community-manager",
		"community.discord-manager",
		"community.stats-rebalancer",
		"community.workshop-manager",
		"community.map-designer",
		"community.sfm-artist",
	]);
});

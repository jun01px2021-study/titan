// The Acrylic Swords of the old site become custom weapons in place (#1650).
//
// Run: bun test src/services/inventory/titan-weapons.test.ts (test env, see BRIEF)
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { InventoryItemModel, mongoose, StoreItemModel } from "@hype/db";
import { KEPT_WEAPON_ITEM_TYPE } from "@hype/game-contract";

import { keptWeaponKey } from "../game/items/weapons";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createCopies } from "./item-gateway";
import { gameWeapons, getWeaponLoadout, setWeapon } from "./loadout-weapons";
import { TITAN_WEAPONS, titanWeaponOf } from "./titan-weapons";
import { convertTitanWeapons } from "./titan-weapons-convert";
import {
	compareTitanWeapons,
	type SavedTitanWeapon,
	saveTitanWeapons,
	undoTitanWeapons,
} from "./titan-weapons-undo";

const LEVEL_3 = "Acrylic Sword (Lvl 3)";

beforeAll(async () => {
	await setupGameTests(["StoreItem"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/** The level 3 sword as the old site stored it, with a copy per owner. */
async function oldSword(...owners: mongoose.Types.ObjectId[]) {
	const def = await StoreItemModel.create({
		function: '4:132 3 100 14 0 0 tf_weapon_sword "134 ; 1" "699 ; 2.0"',
		legacyId: 3221,
		loadoutSlot: 60,
		name: LEVEL_3,
		quality: "Legendary",
		type: "Weapon",
	});
	await InventoryItemModel.create(
		owners.map((userId, i) => ({ itemId: def._id, serial: 900 + i, userId }))
	);
	return def._id;
}

const level3 = async (write: boolean) =>
	(await convertTitanWeapons(write)).find((row) => row.name === LEVEL_3);

const user = () => new mongoose.Types.ObjectId();

describe("Titan weapons", () => {
	test("have the key a kept weapon has", () => {
		expect(TITAN_WEAPONS.map(({ weapon }) => keptWeaponKey(weapon))).toEqual(
			TITAN_WEAPONS.map(({ key }) => key)
		);
	});

	test("are found by that key only", () => {
		expect(titanWeaponOf(`titan:132:${LEVEL_3}:Legendary`)).toMatchObject({
			classType: 4,
			scale: 2,
			slot: 2,
		});
		expect(titanWeaponOf("giant:15:Giant Heavy's Minigun:Epic")).toBe(
			undefined
		);
		expect(titanWeaponOf(null)).toBe(undefined);
	});
});

describe("what the game servers read", () => {
	// The game server test plays with this file: game/tests/acrylic-swords.sh.
	const FILE = join(
		import.meta.dir,
		"../../../../../game/tests/acrylic-swords.json"
	);

	test.each([1, 5])(
		"is the file of the game server test: level %d",
		async (level) => {
			const { legacyId, weapon } = TITAN_WEAPONS[level - 1] ?? {};
			const def = await StoreItemModel.create({
				legacyId,
				loadoutSlot: 60,
				name: weapon?.title,
				quality: weapon?.rarity,
				type: "Weapon",
			});
			const owner = { steamId: "76561198000000000", userId: user() };
			const copy = await InventoryItemModel.create({
				itemId: def._id,
				userId: owner.userId,
			});
			await convertTitanWeapons(true);
			await setWeapon(owner, 0, 4, 2, String(copy._id));
			const file = JSON.parse(readFileSync(FILE, "utf8"))[`level${level}`];
			expect(await gameWeapons(owner.userId, 0)).toEqual([
				{ ...file.weapons[0], inventoryId: String(copy._id) },
			]);
		}
	);
});

describe("convertTitanWeapons", () => {
	test("a dry run counts and changes nothing", async () => {
		const owner = user();
		const id = await oldSword(owner, owner, user());
		expect(await level3(false)).toMatchObject({
			armed: 0,
			copies: 3,
			left: null,
			owners: 2,
			ready: 0,
		});
		expect((await StoreItemModel.findById(id).lean())?.type).toBe("Weapon");
	});

	test("every copy keeps its row, serial and owner, and the loadout has it", async () => {
		const owner = user();
		const id = await oldSword(owner, user());
		const before = await InventoryItemModel.find().sort({ _id: 1 }).lean();
		expect(await level3(true)).toMatchObject({
			armed: 2,
			copies: 2,
			owners: 2,
			ready: 2,
		});
		const after = await InventoryItemModel.find().sort({ _id: 1 }).lean();
		const same = (row: (typeof after)[number]) => [
			String(row._id),
			String(row.itemId),
			row.serial,
			String(row.userId),
		];
		expect(after.map(same)).toEqual(before.map(same));
		expect(await StoreItemModel.findById(id).lean()).toMatchObject({
			function: "",
			name: LEVEL_3,
			quality: "Legendary",
			type: KEPT_WEAPON_ITEM_TYPE,
		});
		const { copies } = await getWeaponLoadout(owner);
		expect(copies).toHaveLength(1);
		expect(copies[0]).toMatchObject({
			classType: 4,
			defindex: 132,
			name: LEVEL_3,
			serial: 900,
			slot: 2,
			source: "titan",
			wear: null,
		});
	});

	test("a second run changes nothing", async () => {
		await oldSword(user());
		await level3(true);
		expect(await level3(true)).toMatchObject({ armed: 0, copies: 1, ready: 1 });
	});

	test("another item under that number is left alone", async () => {
		await StoreItemModel.create({ legacyId: 3221, name: "Hat", type: "Trail" });
		expect((await level3(true))?.left).toBe("item 3221 is Hat");
		expect((await StoreItemModel.findOne().lean())?.type).toBe("Trail");
	});

	test("a copy handed out later has its weapon", async () => {
		const itemId = await oldSword();
		await level3(true);
		const session = await mongoose.startSession();
		await session.withTransaction(async () => {
			await createCopies(
				[
					{
						itemId,
						owner: { steamId: "76561198000000000", userId: user() },
						quantity: 1,
					},
				],
				{ feed: false, origin: "reward" },
				session
			);
		});
		await session.endSession();
		expect((await InventoryItemModel.findOne().lean())?.weapon).toMatchObject({
			attrs: [{ id: 134, value: 1 }],
			scale: 2,
			source: "titan",
		});
	});
});

describe("undoTitanWeapons", () => {
	/** The other four levels, so all five can be saved. */
	async function otherLevels() {
		await StoreItemModel.create(
			TITAN_WEAPONS.filter(({ legacyId }) => legacyId !== 3221).map(
				({ legacyId, weapon }) => ({
					legacyId,
					name: weapon.title,
					quality: weapon.rarity,
					type: "Weapon",
				})
			)
		);
	}

	/** Saved, and read back from its file. */
	const save = async () =>
		JSON.parse(JSON.stringify(await saveTitanWeapons())) as SavedTitanWeapon[];

	const checked = async (saved: SavedTitanWeapon[]) =>
		(await compareTitanWeapons(saved)).find((row) => row.name === LEVEL_3);

	const undone = async (saved: SavedTitanWeapon[], write: boolean) =>
		(await undoTitanWeapons(saved, write)).find((row) => row.name === LEVEL_3);

	test("change, undo, change again: the undo leaves everything as saved", async () => {
		await otherLevels();
		await oldSword(user(), user());
		const saved = await save();
		await level3(true);
		expect(await checked(saved)).toMatchObject({
			definition: false,
			held: { added: 0, same: 0, saved: 2 },
		});
		expect(await undone(saved, false)).toMatchObject({ copies: 2, later: 0 });
		expect(await level3(false)).toMatchObject({ ready: 2 });

		expect(await undone(saved, true)).toMatchObject({
			copies: 2,
			definition: true,
			later: 0,
		});
		for (const row of await compareTitanWeapons(saved)) {
			expect(row.definition).toBe(true);
			expect(row.held.same).toBe(row.held.saved);
		}
		expect(await undone(saved, true)).toMatchObject({
			copies: 0,
			definition: false,
		});
		expect(await level3(true)).toMatchObject({ armed: 2, ready: 2 });
	});

	test("a new owner since then stays, and a copy made since is only counted", async () => {
		await otherLevels();
		const itemId = await oldSword(user());
		const saved = await save();
		await level3(true);
		const buyer = user();
		await InventoryItemModel.updateOne({ itemId }, { userId: buyer });
		await InventoryItemModel.create({
			itemId,
			serial: 950,
			userId: user(),
			weapon: TITAN_WEAPONS[2]?.weapon,
		});
		expect(await undone(saved, true)).toMatchObject({ copies: 1, later: 1 });
		const row = await InventoryItemModel.findOne({ serial: 900 }).lean();
		expect(String(row?.userId)).toBe(String(buyer));
		expect(row?.weapon).toBe(undefined);
	});

	test("nothing is saved once it is changed", async () => {
		await otherLevels();
		await oldSword(user());
		await level3(true);
		await expect(saveTitanWeapons()).rejects.toThrow("changed already");
	});
});

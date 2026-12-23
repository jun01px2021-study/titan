// Old type names at the start of item names (#846): "Battle Call: X" becomes
// "Battle Cry: X" once, the search name follows, the old name is backed up,
// other names and the stored type stay, and a second run finds nothing.
import { describe, expect, test } from "bun:test";

import { itemSearchName, mongoose, StoreItemModel } from "@hype/db";
import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";
import {
	ITEM_NAME_PREFIX_MIGRATION,
	renameOldTypePrefixes,
	renameTitanChristmasItems,
	withNewTypePrefix,
} from "./item-name-prefixes";

setupInventoryDatabase();

const read = async (id: unknown) =>
	await StoreItemModel.findById(id, {
		name: 1,
		searchName: 1,
		type: 1,
	}).lean();

describe("item name prefixes (#846)", () => {
	test("only a leading old type name before a colon changes", () => {
		expect(withNewTypePrefix("Battle Call: Trager")).toBe("Battle Cry: Trager");
		expect(withNewTypePrefix("Medic Cry: Classic")).toBe("Medic Call: Classic");
		expect(withNewTypePrefix("Dispenser Theme: Buu Theme")).toBe(
			"Dispenser Music: Buu Theme"
		);
		expect(withNewTypePrefix("Übercharge Reaction: Chau Chau")).toBe(
			"Ubercharge Music: Chau Chau"
		);
		expect(withNewTypePrefix("taunt reaction:Disco")).toBe("Taunt Music:Disco");
		expect(withNewTypePrefix("Chat Dye: Gamma")).toBe("Chat Paint: Gamma");
		expect(withNewTypePrefix("Name Dye: Gold")).toBe("Name Paint: Gold");
		expect(withNewTypePrefix("Gamma Dye")).toBe("Gamma Dye");
		expect(withNewTypePrefix("My Battle Call: X")).toBe("My Battle Call: X");
		expect(withNewTypePrefix("Battle Calling")).toBe("Battle Calling");
	});

	test("renames the catalog items once and backs up the old names", async () => {
		const call = await makeItem({
			name: "Battle Call: Trager",
			quality: "Rare",
			type: "Battle Call",
		});
		const uber = await makeItem({
			name: "Übercharge Reaction: Chau Chau",
			type: "Ubercharge Reaction",
		});
		const other = await makeItem({ name: "Gamma Dye", type: "Chat Dye" });

		expect(await renameOldTypePrefixes()).toBe(2);
		const renamed = await read(call._id);
		expect(renamed?.name).toBe("Battle Cry: Trager");
		expect(renamed?.searchName).toBe(
			itemSearchName("Rare", "Battle Cry: Trager")
		);
		expect(renamed?.type).toBe("Battle Call");
		expect((await read(uber._id))?.name).toBe("Ubercharge Music: Chau Chau");
		expect((await read(other._id))?.name).toBe("Gamma Dye");

		const backup = await mongoose.connection
			.collection("data_migration_backups")
			.findOne({ docId: call._id, migration: ITEM_NAME_PREFIX_MIGRATION });
		expect(backup?.before).toEqual({ name: "Battle Call: Trager" });

		expect(await renameOldTypePrefixes()).toBe(0);
	});
});

describe("Titan Christmas item names (#305)", () => {
	test("get the year once; other names stay", async () => {
		const spawn = await makeItem({
			name: "Spawn Music: Jingle Bells (Titan Christmas)",
			quality: "Rare",
			type: "Spawn Music",
		});
		const other = await makeItem({ name: "Titan Christmas Card" });
		expect(await renameTitanChristmasItems()).toBe(1);
		const name = "Spawn Music: Jingle Bells (Titan Christmas 2026)";
		const renamed = await read(spawn._id);
		expect(renamed?.name).toBe(name);
		expect(renamed?.searchName).toBe(itemSearchName("Rare", name));
		expect((await read(other._id))?.name).toBe("Titan Christmas Card");
		expect(await renameTitanChristmasItems()).toBe(0);
	});
});

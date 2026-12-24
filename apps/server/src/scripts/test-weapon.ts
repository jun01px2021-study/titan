#!/usr/bin/env bun
/**
 * Dev/test only: two worn weapons kept from MvM and the biggest Acrylic Sword
 * (#1650) for a demo user, for the e2e flow of the weapon loadout (#1349, #1599).
 *
 *   HYPE_TEST_SESSIONS=true bun src/scripts/test-weapon.ts --user u06
 *
 * Prints JSON [{ inventoryId, name }]. Refuses wherever test sessions are
 * refused (NODE_ENV production, https auth origin, no opt-in).
 */
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
	options: { user: { default: "u06", type: "string" } },
});

process.env.JOBS_ENABLED = "false";
const { ENV } = await import("../env.server");
const { assertTestSessionsAllowed } = await import("./lib/test-session");
try {
	assertTestSessionsAllowed(ENV);
} catch (error) {
	console.error((error as Error).message);
	process.exit(1);
}

const { createDb, InventoryItemModel, mongoose, StoreItemModel, UserModel } =
	await import("@hype/db");
const { grantItems } = await import("../services/inventory/items");
const { TITAN_WEAPONS } = await import("../services/inventory/titan-weapons");
const { DEMO_PEOPLE, demoSteamId } = await import("./seed-demo/data");

const WEAPONS = [
	{
		quality: "Epic",
		weapon: {
			attrs: [
				{ id: 2, value: 1.5 },
				{ id: 6, value: 0.8 },
			],
			classType: 6,
			defindex: 15,
			durability: 318,
			entityClass: "tf_weapon_minigun",
			maxDurability: 900,
			scale: 1.75,
			slot: 0,
			source: "giant",
			title: "Giant Heavy's Minigun",
		},
	},
	{
		quality: "Rare",
		weapon: {
			attrs: [{ id: 4, value: 1.25 }],
			classType: 6,
			defindex: 11,
			durability: 212,
			entityClass: "tf_weapon_shotgun_hwg",
			maxDurability: 400,
			scale: 1,
			slot: 1,
			source: "robot",
			title: "Robot Heavy's Shotgun",
		},
	},
];

let exit = 0;
try {
	await createDb(ENV, { appName: "hype-test-weapon" });
	const index = DEMO_PEOPLE.findIndex((p) => p.key === args.user);
	const steamId = index >= 0 ? demoSteamId(index) : args.user;
	const user = await UserModel.findOne({ steamId }).lean();
	const userId = user?._id;
	if (!userId) {
		throw new Error(`No demo user ${args.user}: seed first`);
	}
	const made = await Promise.all(
		WEAPONS.map(async ({ quality, weapon }) => {
			const item = await StoreItemModel.create({
				name: weapon.title,
				quality,
				type: "Custom Weapon",
			});
			const [inventoryId] = await grantItems(
				{ steamId, userId },
				String(item._id),
				1,
				undefined,
				{ cause: { origin: "unknown" } }
			);
			await InventoryItemModel.updateOne(
				{ _id: inventoryId },
				{ $set: { weapon } }
			);
			return { inventoryId: String(inventoryId), name: weapon.title };
		})
	);
	// A Titan weapon: its copy gets the weapon from the definition's key.
	const sword = TITAN_WEAPONS.at(-1);
	if (!sword) {
		throw new Error("No Titan weapon");
	}
	const { rarity, title } = sword.weapon;
	const definition = await StoreItemModel.findOneAndUpdate(
		{ weaponKey: sword.key },
		{
			$setOnInsert: { name: title, quality: rarity, type: "Custom Weapon" },
		},
		{ returnDocument: "after", upsert: true }
	);
	const [inventoryId] = await grantItems(
		{ steamId, userId },
		String(definition._id),
		1,
		undefined,
		{ cause: { origin: "unknown" } }
	);
	made.push({ inventoryId: String(inventoryId), name: title });
	console.log(JSON.stringify(made));
} catch (error) {
	console.error((error as Error).message);
	exit = 1;
} finally {
	await mongoose.disconnect();
}
process.exit(exit);

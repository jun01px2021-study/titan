// HTTP checks of the Blueprints page and the kits it makes (#1658, #1844): a
// craft uses the picked weapons up once, a locked one stops it, and the kit then
// repairs or reinforces a weapon once, however often the button is pressed.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/routes/blueprints.routes.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { createHmac, randomUUID } from "node:crypto";

import { REPAIR_OUTCOMES } from "@hype/contracts/weapon-kits";
import { weaponSlotId } from "@hype/contracts/weapon-loadout";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const {
	BlueprintCraftModel,
	InventoryItemModel,
	LoadoutSlotModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} = await import("@hype/db");
const { createApp } = await import("../app");
const { ENV } = await import("../env.server");
const { auth } = await import("../services");
const { invalidateStoreCatalog } = await import(
	"../services/inventory/catalog-cache"
);
const { grantItems } = await import("../services/inventory/items");
const { ensureWeaponKitItems } = await import(
	"../services/inventory/weapon-kit-items"
);

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const CRAFT = "/api/blueprints/weapon-repair-kit/craft";
const CRAFT_REINFORCE = "/api/blueprints/weapon-reinforcement-kit/craft";

interface User {
	cookie: string;
	steamId: string;
	userId: string;
}

let n = 76_561_198_358_300_000n;
let defs = 96_000;

/** A signed-in player with a profile. */
async function makeUser(): Promise<User> {
	n += 1n;
	const steamId = String(n);
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `smith-${steamId.slice(-5)}`,
			role: "user",
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `Smith ${steamId.slice(-5)}`,
		steamId,
		userId: user.id,
	});
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
		steamId,
		userId: user.id,
	};
}

async function call(
	user: User | null,
	path: string,
	body?: object,
	key: string = randomUUID()
) {
	const res = await app.request(path, {
		headers: {
			"content-type": "application/json",
			origin: ORIGIN,
			...(body ? { "idempotency-key": key } : {}),
			...(user ? { cookie: user.cookie } : {}),
		},
		...(body ? { body: JSON.stringify(body), method: "POST" } : {}),
	});
	const text = await res.text();
	return { json: text ? JSON.parse(text) : null, status: res.status };
}

/** A custom weapon of the player: an unworn giant's one unless told otherwise. */
async function giveWeapon(user: User, weapon: object = {}): Promise<string> {
	defs += 1;
	const title = `Giant Heavy's Minigun ${defs}`;
	const def = await StoreItemModel.create({
		legacyId: defs,
		name: title,
		price: 0,
		quality: "Uncommon",
		type: "Custom Weapon",
	});
	invalidateStoreCatalog();
	const [id] = await grantItems(user, def._id, 1, undefined, {
		cause: { origin: "drop" },
	});
	await InventoryItemModel.updateOne(
		{ _id: id },
		{
			$set: {
				weapon: {
					attrs: [{ id: 2, value: 1.5 }],
					classType: 6,
					defindex: 15,
					entityClass: "tf_weapon_minigun",
					maxDurability: 900,
					rarity: "Uncommon",
					slot: 0,
					source: "giant",
					title,
					...weapon,
				},
			},
		}
	);
	return String(id);
}

const threeWeapons = async (user: User): Promise<string[]> => [
	await giveWeapon(user),
	await giveWeapon(user),
	await giveWeapon(user),
];

const picksOf = (ids: readonly string[]) => ({
	inputs: Object.fromEntries(ids.map((id, at) => [`weapon:${at}`, id])),
});

/** How many of these copies are still there. */
const left = (ids: readonly string[]) =>
	InventoryItemModel.countDocuments({ _id: { $in: ids } });

beforeAll(async () => {
	await mongoose.connection.asPromise();
}, 60_000);
beforeEach(async () => {
	await clearTestDatabase();
	await ensureWeaponKitItems();
	invalidateStoreCatalog();
});
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("the Blueprints page", () => {
	test("has the two real recipes, also signed out", async () => {
		const { json, status } = await call(null, "/api/blueprints");
		expect(status).toBe(200);
		expect(json.blueprints).toMatchObject([
			{
				id: "weapon-repair-kit",
				inputs: [{ count: 3, match: { type: "Custom Weapon" } }],
				output: { item: { name: "Weapon Repair Kit" }, quantity: 1 },
			},
			{
				id: "weapon-reinforcement-kit",
				inputs: [{ count: 5, match: { type: "Custom Weapon" } }],
				output: { item: { name: "Weapon Reinforcement Kit" }, quantity: 1 },
			},
		]);
		expect((await call(null, "/api/blueprints/me")).status).toBe(401);
	});

	test("lists the weapons with what keeps each one out", async () => {
		const ann = await makeUser();
		const found = await giveWeapon(ann, {
			source: "find",
			title: "Old Faithful",
		});
		const exotic = await giveWeapon(ann, { rarity: "Exotic" });
		const legend = await giveWeapon(ann, { source: "legend" });
		await giveWeapon(ann, { brokenAt: new Date(), durability: 0 });
		const { json } = await call(ann, "/api/blueprints/me");
		const byId = new Map(
			(json.inventory as { id: string }[]).map((item) => [item.id, item])
		);
		expect([...byId.keys()].sort()).toEqual([exotic, found, legend].sort());
		expect(byId.get(found)).toMatchObject({
			byHand: false,
			name: "Old Faithful",
		});
		expect(byId.get(exotic)).toMatchObject({ byHand: true });
		expect(byId.get(legend)).toMatchObject({ byHand: true, wear: null });
	});
});

describe("crafting a Weapon Repair Kit", () => {
	test("uses three weapons up once, also when it is sent twice", async () => {
		const ann = await makeUser();
		const ids = await threeWeapons(ann);
		const key = randomUUID();
		const made = await call(ann, CRAFT, picksOf(ids), key);
		expect(made.status).toBe(200);
		expect(made.json.record).toMatchObject({
			blueprintId: "weapon-repair-kit",
			quantity: 1,
			result: { name: "Weapon Repair Kit" },
			tradable: true,
		});
		expect(await left(ids)).toBe(0);
		expect(await left([made.json.inventoryId])).toBe(1);

		// The same press again answers with the same kit.
		const again = await call(ann, CRAFT, picksOf(ids), key);
		expect(again.json.inventoryId).toBe(made.json.inventoryId);
		// A new try with weapons that are gone makes nothing.
		const late = await call(ann, CRAFT, picksOf(ids));
		expect(late.status).toBe(409);
		expect(late.json.error.code).toBe("CRAFT_INPUTS_CHANGED");
		expect(await BlueprintCraftModel.countDocuments({})).toBe(1);

		const { json } = await call(ann, "/api/blueprints/me");
		expect(json.inventory).toEqual([]);
		expect(json.history).toMatchObject([
			{ blueprintName: "Weapon Repair Kit", id: made.json.record.id },
		]);
		expect(json.history[0].destroyed).toHaveLength(3);
	});

	test("two crafts at once with the same weapon make one kit", async () => {
		const ann = await makeUser();
		const [shared = "", ...first] = await threeWeapons(ann);
		const second = [await giveWeapon(ann), await giveWeapon(ann)];
		const tries = await Promise.all([
			call(ann, CRAFT, picksOf([shared, ...first])),
			call(ann, CRAFT, picksOf([shared, ...second])),
		]);
		expect(tries.map(({ status }) => status).sort()).toEqual([200, 409]);
		expect(await left([...first, ...second])).toBe(2);
		expect(await BlueprintCraftModel.countDocuments({})).toBe(1);
	});

	test("changes nothing with a weapon that may not go in", async () => {
		const ann = await makeUser();
		const bob = await makeUser();
		const [a = "", b = ""] = await threeWeapons(ann);

		const favourite = await giveWeapon(ann);
		await InventoryItemModel.updateOne(
			{ _id: favourite },
			{ $set: { favourite: true } }
		);
		const picked = await giveWeapon(ann);
		const copy = await InventoryItemModel.findById(picked).lean();
		await LoadoutSlotModel.create({
			inventoryId: picked,
			itemId: copy?.itemId,
			preset: 1,
			slot: weaponSlotId(6, 0),
			steamId: ann.steamId,
			userId: ann.userId,
		});
		const broken = await giveWeapon(ann, {
			brokenAt: new Date(),
			durability: 0,
		});
		const bobs = await giveWeapon(bob);
		const wrong = [favourite, picked, broken, bobs, a];
		for (const third of wrong) {
			// biome-ignore lint/performance/noAwaitInLoops: one try after the other
			const tried = await call(ann, CRAFT, picksOf([a, b, third]));
			expect(tried.status).toBe(409);
			expect(tried.json.error.code).toBe("CRAFT_INPUTS_CHANGED");
		}
		expect(await left([b, ...wrong])).toBe(6);
		expect(await BlueprintCraftModel.countDocuments({})).toBe(0);
		expect((await call(ann, CRAFT, picksOf([a, b]))).status).toBe(409);
		expect((await call(null, CRAFT, picksOf([a, b]))).status).toBe(401);
		const unknown = "/api/blueprints/nothing/craft";
		expect((await call(ann, unknown, picksOf([a, b]))).status).toBe(404);
	});
});

test("a crafted kit repairs a worn weapon, once per press", async () => {
	const ann = await makeUser();
	const made = await call(ann, CRAFT, picksOf(await threeWeapons(ann)));
	const toolId = made.json.inventoryId;
	const worn = await giveWeapon(ann, { durability: 100 });
	const path = `/api/inventory/items/${worn}/repair`;
	const key = randomUUID();

	const first = await call(ann, path, { toolId }, key);
	expect(first.status).toBe(200);
	const { after, before, outcome } = first.json.repair;
	expect(REPAIR_OUTCOMES).toContain(outcome);
	expect(before).toMatchObject({ left: 100, max: 900 });
	expect(first.json.item).toMatchObject({ id: worn, wear: after });
	expect(await left([toolId])).toBe(0);

	const again = await call(ann, path, { toolId }, key);
	expect(again.json.repair).toEqual(first.json.repair);
	// The kit is gone: another press with a new key can not use it.
	const other = await giveWeapon(ann, { durability: 100 });
	const spent = await call(ann, `/api/inventory/items/${other}/repair`, {
		toolId,
	});
	expect(spent.status).toBe(404);
	const stored = await InventoryItemModel.findById(worn).lean();
	expect(stored?.weapon?.durability).toBe(after.left);
});

test("five weapons make a kit that reinforces one, once per press", async () => {
	const ann = await makeUser();
	const four = [...(await threeWeapons(ann)), await giveWeapon(ann)];
	const locked = await giveWeapon(ann);
	const lock = (favourite: boolean) =>
		InventoryItemModel.updateOne({ _id: locked }, { $set: { favourite } });
	const picks = picksOf([...four, locked]);
	await lock(true);
	expect((await call(ann, CRAFT_REINFORCE, picks)).status).toBe(409);
	expect(await left([...four, locked])).toBe(5);
	await lock(false);
	const made = await call(ann, CRAFT_REINFORCE, picks);
	expect(made.json.record.result.name).toBe("Weapon Reinforcement Kit");
	expect(await left([...four, locked])).toBe(0);

	const toolId = made.json.inventoryId;
	const weapon = await giveWeapon(ann);
	const path = `/api/inventory/items/${weapon}/reinforce`;
	const key = randomUUID();
	const first = await call(ann, path, { toolId }, key);
	expect(first.status).toBe(200);
	const { after, before } = first.json.reinforcement;
	expect(before).toMatchObject({ left: 900, percent: 100 });
	expect(after).toMatchObject({ left: 1350, percent: 150 });
	expect(first.json.item).toMatchObject({ id: weapon, wear: after });
	expect(await left([toolId])).toBe(0);
	const again = await call(ann, path, { toolId }, key);
	expect(again.json.reinforcement).toEqual(first.json.reinforcement);
	const stored = await InventoryItemModel.findById(weapon).lean();
	expect(stored?.weapon?.durability).toBe(1350);
});

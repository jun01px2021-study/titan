// Wearing a saved loadout on Titan's servers (#1726): one per class and
// loadout preset, only your own, following edits and deletes, and never a
// Titan item.

import { beforeEach, describe, expect, test } from "bun:test";
import type {
	ActiveLoadouts,
	PresetLoadouts,
	WeaponCounts,
	WornItems,
} from "@hype/contracts/tf2-creations/active";
import type { Loadout } from "@hype/contracts/tf2-creations/loadout";
import type {
	PresetChange,
	SavedPresets,
} from "@hype/contracts/tf2-creations/preset-changes";
import { weaponSlotId } from "@hype/contracts/weapon-loadout";
import { sleep } from "bun";

import { clearFlagsCache, setFlag } from "../../services/core/flags";
import { clearCache } from "../../services/stats/cache";
import { WORN_ITEMS_KEY } from "../../services/tf2/creations/worn-items";
import {
	ban,
	call,
	clearCreations,
	db,
	expectError,
	makeUser,
	NO_SUCH_SLUG,
	ok,
	registerCreationsSuite,
	type SessionUser,
	SOLDIER_PAYLOAD,
	STOCK_SCOUT_PAYLOAD,
	saveLoadout,
} from "./testing/kit";

registerCreationsSuite();
beforeEach(clearCreations);

const read = async (user: SessionUser) =>
	(await ok<ActiveLoadouts>(await call("GET", "/active", user))).active;
const wear = async (user: SessionUser, slug: string) =>
	(
		await ok<ActiveLoadouts>(
			await call("PUT", "/active", user, { body: { slug } })
		)
	).active;

const inPreset = async (user: SessionUser, preset: number) =>
	(
		await ok<PresetLoadouts>(
			await call("GET", `/active/presets/${preset}`, user)
		)
	).loadouts;
const pick = async (
	user: SessionUser,
	preset: number,
	payload: Loadout["Payload"]
) =>
	(
		await ok<PresetLoadouts>(
			await call("PUT", `/active/presets/${preset}`, user, { body: payload })
		)
	).loadouts;
/** The player switches to this preset. */
const use = (user: SessionUser, preset: number) =>
	db.ProfileModel.updateOne(
		{ userId: user.id },
		{ $set: { "gameSettings.loadoutPreset": preset } }
	);

describe("the loadouts a player wears in game", () => {
	test("one per class: a second Scout loadout replaces the first", async () => {
		const ann = await makeUser();
		expect(await read(ann)).toEqual([]);
		const first = await saveLoadout(ann, { name: "First" });
		const second = await saveLoadout(ann, {
			name: "Second",
			visibility: "private",
		});
		const soldier = await saveLoadout(ann, {
			name: "Rocket",
			payload: SOLDIER_PAYLOAD,
		});
		await wear(ann, first.slug);
		await wear(ann, soldier.slug);
		const worn = await wear(ann, second.slug);
		expect(worn.toSorted((a, b) => a.name.localeCompare(b.name))).toEqual([
			{ class: "soldier", name: "Rocket", slug: soldier.slug },
			{ class: "scout", name: "Second", slug: second.slug },
		]);
		expect(await db.Tf2ActiveLoadoutModel.countDocuments({})).toBe(2);
		// Looks only: none of it is in the player's Titan inventory.
		expect(await db.InventoryItemModel.countDocuments({ userId: ann.id })).toBe(
			0
		);
	});

	test("ten clicks at once still leave one", async () => {
		const ann = await makeUser();
		const saved = await Promise.all([saveLoadout(ann), saveLoadout(ann)]);
		await Promise.all(
			Array.from({ length: 10 }, (_, i) =>
				wear(ann, saved[i % 2]?.slug ?? NO_SUCH_SLUG)
			)
		);
		expect(await read(ann)).toHaveLength(1);
	});

	test("clearing a class leaves the others", async () => {
		const ann = await makeUser();
		await wear(ann, (await saveLoadout(ann)).slug);
		await wear(
			ann,
			(await saveLoadout(ann, { payload: SOLDIER_PAYLOAD })).slug
		);
		const { active } = await ok<ActiveLoadouts>(
			await call("DELETE", "/active/scout", ann)
		);
		expect(active.map((row) => row.class)).toEqual(["soldier"]);
		// Nothing to clear is no error.
		await ok(await call("DELETE", "/active/scout", ann));
		await expectError(
			await call("DELETE", "/active/civilian", ann),
			400,
			"VALIDATION_ERROR"
		);
	});

	test("an edit shows, another class takes it off, a delete too", async () => {
		const ann = await makeUser();
		const { slug } = await saveLoadout(ann);
		await wear(ann, slug);
		const touched = async () =>
			(await db.Tf2ActiveLoadoutModel.findOne({ userId: ann.id }).lean())
				?.updatedAt;
		const before = await touched();
		await ok(
			await call("PATCH", `/${slug}`, ann, { body: { name: "Renamed" } })
		);
		expect(await read(ann)).toEqual([
			{ class: "scout", name: "Renamed", slug },
		]);
		// The write the game servers are told of.
		expect(Number(await touched())).toBeGreaterThan(Number(before));

		await ok(
			await call("PATCH", `/${slug}`, ann, {
				body: { payload: SOLDIER_PAYLOAD },
			})
		);
		expect(await read(ann)).toEqual([]);

		await wear(ann, slug);
		expect((await call("DELETE", `/${slug}`, ann)).status).toBe(204);
		expect(await db.Tf2ActiveLoadoutModel.countDocuments({})).toBe(0);
	});

	test("only your own, signed in and not banned", async () => {
		const [ann, bob] = await Promise.all([makeUser(), makeUser()]);
		const open = await saveLoadout(ann);
		const secret = await saveLoadout(ann, { visibility: "private" });
		const put = (slug: string, user: SessionUser | null) =>
			call("PUT", "/active", user, { body: { slug } });
		await expectError(await put(open.slug, bob), 403, "FORBIDDEN");
		await expectError(await put(secret.slug, bob), 404, "NOT_FOUND");
		await expectError(await put(NO_SUCH_SLUG, ann), 404, "NOT_FOUND");
		expect((await put(open.slug, null)).status).toBe(401);
		expect((await call("GET", "/active")).status).toBe(401);
		await ban(ann);
		expect((await put(open.slug, ann)).status).toBe(403);
		expect(await db.Tf2ActiveLoadoutModel.countDocuments({})).toBe(0);
	});

	test("the answer says when loadouts are off everywhere", async () => {
		const ann = await makeUser();
		const { slug } = await saveLoadout(ann, { payload: STOCK_SCOUT_PAYLOAD });
		await wear(ann, slug);
		await setFlag("wearLoadouts", false, ann.id);
		try {
			const off = await ok<ActiveLoadouts>(await call("GET", "/active", ann));
			expect(off).toMatchObject({ active: [{ slug }], enabled: false });
		} finally {
			await setFlag("wearLoadouts", true, ann.id);
			clearFlagsCache();
		}
	});
});

describe("what my Strange weapons counted", () => {
	test("all of mine in one answer, nobody else's", async () => {
		const [ann, bob] = await Promise.all([makeUser(), makeUser()]);
		await db.Tf2LoadoutKillsModel.create([
			{ counts: { "39": 35, "82": 4200 }, defindex: 205, userId: ann.id },
			{ defindex: 6, kills: 2, userId: ann.id },
			{ defindex: 6, kills: 50, userId: bob.id },
		]);
		const counted = await ok<WeaponCounts>(
			await call("GET", "/active/counts", ann)
		);
		expect(counted.weapons).toEqual([
			{ defindex: 6, kills: 2, parts: [] },
			{
				defindex: 205,
				kills: 0,
				parts: [
					{ count: 35, type: 39 },
					{ count: 4200, type: 82 },
				],
			},
		]);
	});

	test("nothing yet is an empty list; signed out is refused", async () => {
		const ann = await makeUser();
		expect(
			await ok<WeaponCounts>(await call("GET", "/active/counts", ann))
		).toEqual({ weapons: [] });
		expect((await call("GET", "/active/counts")).status).toBe(401);
	});
});

describe("what a preset wears", () => {
	const BAT_ONLY: Loadout["Payload"] = {
		...STOCK_SCOUT_PAYLOAD,
		held: "melee",
		items: [{ defindex: 0, killstreak: 1, slot: "melee" }],
	};

	test("the first pick makes a draft, the next ones change it", async () => {
		const ann = await makeUser();
		expect(await inPreset(ann, 0)).toEqual([]);
		// Taking off what was never on makes nothing.
		expect(await pick(ann, 0, { ...BAT_ONLY, items: [] })).toEqual([]);

		const [first] = await pick(ann, 0, STOCK_SCOUT_PAYLOAD);
		expect(first).toEqual({
			class: "scout",
			name: "Scout A",
			payload: STOCK_SCOUT_PAYLOAD,
			saved: null,
			slug: expect.any(String),
		});
		const [next] = await pick(ann, 0, BAT_ONLY);
		expect(next).toMatchObject({ payload: BAT_ONLY, slug: first?.slug });
		expect(
			await db.Tf2CreationModel.find({ userId: ann.id }).lean()
		).toMatchObject([{ name: "Scout A", visibility: "private" }]);
		// The same loadout the TF2 builder shows as in use.
		expect(await read(ann)).toMatchObject([{ slug: first?.slug }]);
	});

	test("each preset wears its own", async () => {
		const ann = await makeUser();
		await pick(ann, 0, STOCK_SCOUT_PAYLOAD);
		await pick(ann, 7, BAT_ONLY);
		await pick(ann, 7, SOLDIER_PAYLOAD);
		expect(await inPreset(ann, 0)).toMatchObject([
			{ name: "Scout A", payload: STOCK_SCOUT_PAYLOAD },
		]);
		expect(await inPreset(ann, 7)).toHaveLength(2);
		expect(await read(ann)).toMatchObject([{ name: "Scout A" }]);
		await use(ann, 7);
		expect((await read(ann)).map((row) => row.name).toSorted()).toEqual([
			"Scout H",
			"Soldier H",
		]);
		await ok(await call("DELETE", "/active/scout", ann));
		expect(await inPreset(ann, 7)).toMatchObject([{ class: "soldier" }]);
		expect(await inPreset(ann, 0)).toHaveLength(1);
	});

	test("a shared loadout, or one of two presets, stays as it is", async () => {
		const ann = await makeUser();
		const shared = await saveLoadout(ann, { name: "Shared" });
		await wear(ann, shared.slug);
		const [copy] = await pick(ann, 0, BAT_ONLY);
		expect(copy?.name).toBe("Scout A");
		expect(copy?.slug).not.toBe(shared.slug);

		// The copy in a second preset too: a pick there leaves the first alone.
		await use(ann, 1);
		await wear(ann, copy?.slug ?? NO_SUCH_SLUG);
		const [second] = await pick(ann, 1, STOCK_SCOUT_PAYLOAD);
		expect(second?.name).toBe("Scout B");
		expect(await inPreset(ann, 0)).toMatchObject([{ payload: BAT_ONLY }]);
		const kept = await ok<Loadout["Detail"]>(
			await call("GET", `/${shared.slug}`, ann)
		);
		expect(kept.payload).toEqual(STOCK_SCOUT_PAYLOAD);
	});

	test("bad items, presets and players are refused", async () => {
		const ann = await makeUser();
		const put = (preset: number, body: unknown, user: SessionUser | null) =>
			call("PUT", `/active/presets/${preset}`, user, { body });
		await expectError(
			await put(
				0,
				{ ...BAT_ONLY, items: [{ defindex: 999_999, slot: "melee" }] },
				ann
			),
			400,
			"LOADOUT_ITEMS_INVALID"
		);
		await expectError(await put(8, BAT_ONLY, ann), 400, "VALIDATION_ERROR");
		expect((await put(0, BAT_ONLY, null)).status).toBe(401);
		await ban(ann);
		expect((await put(0, BAT_ONLY, ann)).status).toBe(403);
		expect(await db.Tf2ActiveLoadoutModel.countDocuments({})).toBe(0);
	});
});

test("how many players wear an item: each counts once, no name", async () => {
	const ann = await makeUser();
	const bob = await makeUser();
	await pick(ann, 0, STOCK_SCOUT_PAYLOAD);
	await pick(ann, 1, STOCK_SCOUT_PAYLOAD);
	await pick(bob, 0, {
		...STOCK_SCOUT_PAYLOAD,
		items: [{ defindex: 13, slot: "primary" }],
	});
	clearCache(WORN_ITEMS_KEY);
	expect(await ok<WornItems>(await call("GET", "/worn"))).toEqual({
		items: [
			{ defindex: 13, players: 2 },
			{ defindex: 0, players: 1 },
			{ defindex: 23, players: 1 },
		],
	});
	clearCache(WORN_ITEMS_KEY);
});

describe("many classes and presets in one request", () => {
	const PATH = "/active/presets";
	const hat = (cls: "scout" | "soldier"): Loadout["Payload"] => ({
		class: cls,
		held: "primary",
		items: [
			{
				defindex: cls === "scout" ? 126 : 378,
				paint: 1,
				quality: "strange",
				slot: "cosmetic",
			},
		],
		schemaVersion: 1,
	});
	const put = (user: SessionUser | null, changes: PresetChange[]) =>
		call("PUT", PATH, user, { body: { changes } });
	const save = async (user: SessionUser, changes: PresetChange[]) =>
		(await ok<SavedPresets>(await put(user, changes))).presets;
	const rows = (user: SessionUser) =>
		db.Tf2ActiveLoadoutModel.countDocuments({ userId: user.id });

	test("two classes in two presets, and back again", async () => {
		const ann = await makeUser();
		await pick(ann, 0, STOCK_SCOUT_PAYLOAD);
		const saved = await save(ann, [
			{ payload: hat("scout"), preset: 0 },
			{ payload: hat("soldier"), preset: 0 },
			{ payload: hat("soldier"), preset: 3 },
		]);
		expect(saved.map(({ preset }) => preset)).toEqual([0, 3]);
		expect(saved[0]?.loadouts).toHaveLength(2);
		expect(saved[1]?.loadouts).toMatchObject([
			{ name: "Soldier D", payload: hat("soldier") },
		]);
		// The Scout keeps his loadout: only its items changed.
		expect(await inPreset(ann, 0)).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ name: "Scout A", payload: hat("scout") }),
				expect.objectContaining({ name: "Soldier A" }),
			])
		);
		expect(await rows(ann)).toBe(3);

		// Undo sends what each class had: nothing on the Soldier.
		const back = await save(ann, [
			{ payload: STOCK_SCOUT_PAYLOAD, preset: 0 },
			{ payload: { ...hat("soldier"), items: [] }, preset: 0 },
			{ payload: { ...hat("soldier"), items: [] }, preset: 3 },
		]);
		const items = back.flatMap(({ loadouts }) =>
			loadouts.map(({ class: cls, payload }) => [cls, payload.items.length])
		);
		expect(items.toSorted()).toEqual([
			["scout", 3],
			["soldier", 0],
			["soldier", 0],
		]);
	});

	test("the same request twice at once makes one loadout a class", async () => {
		const ann = await makeUser();
		const changes = [
			{ payload: hat("scout"), preset: 0 },
			{ payload: hat("soldier"), preset: 0 },
		];
		await Promise.all([save(ann, changes), save(ann, changes)]);
		expect(await rows(ann)).toBe(2);
		expect(await db.Tf2CreationModel.countDocuments({ userId: ann.id })).toBe(
			2
		);
	});

	test("the game is told when only the items change", async () => {
		const ann = await makeUser();
		await save(ann, [{ payload: hat("scout"), preset: 0 }]);
		const told = async () =>
			Number(
				(await db.Tf2ActiveLoadoutModel.findOne({ userId: ann.id }).lean())
					?.updatedAt
			);
		const before = await told();
		await sleep(5);
		await save(ann, [{ payload: STOCK_SCOUT_PAYLOAD, preset: 0 }]);
		expect(await told()).toBeGreaterThan(before);
	});

	test("one refused item saves nothing", async () => {
		const ann = await makeUser();
		// A Soldier's hat on the Scout.
		const wrong = { ...hat("scout"), items: hat("soldier").items };
		await expectError(
			await put(ann, [
				{ payload: hat("soldier"), preset: 0 },
				{ payload: wrong, preset: 1 },
			]),
			400,
			"LOADOUT_ITEMS_INVALID"
		);
		expect(await rows(ann)).toBe(0);
		expect(await db.Tf2CreationModel.countDocuments({ userId: ann.id })).toBe(
			0
		);
	});

	test("a kept weapon leaves its slot, and one that is gone stops it all", async () => {
		const ann = await makeUser();
		const slot = { preset: 0, slot: weaponSlotId(1, 0) };
		await db.LoadoutSlotModel.create({
			...slot,
			inventoryId: new db.mongoose.Types.ObjectId(),
			itemId: new db.mongoose.Types.ObjectId(),
			steamId: ann.steamId,
			userId: ann.id,
		});
		const picked = () =>
			db.LoadoutSlotModel.countDocuments({ ...slot, userId: ann.id });
		await expectError(
			await put(ann, [
				{
					kept: [{ inventoryId: "0123456789abcdef01234567", slot: 0 }],
					payload: STOCK_SCOUT_PAYLOAD,
					preset: 0,
				},
			]),
			404,
			"ITEM_NOT_FOUND"
		);
		expect(await rows(ann)).toBe(0);
		expect(await picked()).toBe(1);
		await save(ann, [
			{
				kept: [{ inventoryId: null, slot: 0 }],
				payload: STOCK_SCOUT_PAYLOAD,
				preset: 0,
			},
		]);
		expect(await picked()).toBe(0);
	});

	test("a class twice, no change at all, and other players are refused", async () => {
		const ann = await makeUser();
		const twice = { payload: hat("scout"), preset: 0 };
		await expectError(await put(ann, [twice, twice]), 400, "VALIDATION_ERROR");
		await expectError(await put(ann, []), 400, "VALIDATION_ERROR");
		expect((await put(null, [twice])).status).toBe(401);
		await ban(ann);
		expect((await put(ann, [twice])).status).toBe(403);
		expect(await rows(ann)).toBe(0);
	});
});

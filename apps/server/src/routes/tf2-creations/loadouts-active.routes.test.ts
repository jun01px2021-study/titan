// Wearing a saved loadout on Titan's servers (#1726): one per class, only
// your own, following edits and deletes, and never a Titan item.

import { beforeEach, describe, expect, test } from "bun:test";
import type { ActiveLoadouts } from "@hype/contracts/tf2-creations/active";

import { clearFlagsCache, setFlag } from "../../services/core/flags";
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

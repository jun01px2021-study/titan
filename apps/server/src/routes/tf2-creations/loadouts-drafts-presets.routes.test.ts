// Unsaved picks (#2031) in the changes of whole presets (#2024): what empties a
// preset puts them in the player's list, and Undo puts them back as they were.

import { beforeEach, describe, expect, test } from "bun:test";
import type {
	LoadoutPresetView,
	PresetUndo,
} from "@hype/contracts/loadout-presets";
import type { PresetLoadouts } from "@hype/contracts/tf2-creations/active";
import type { Loadout } from "@hype/contracts/tf2-creations/loadout";
import type { Wear } from "@hype/contracts/tf2-creations/wear";

import {
	call,
	callPresets,
	clearCreations,
	type Detail,
	db,
	expectError,
	makeUser,
	ok,
	type Page,
	registerCreationsSuite,
	type SessionUser,
	SOLDIER_PAYLOAD,
	STOCK_SCOUT_PAYLOAD,
	saveLoadout,
} from "./testing/kit";

registerCreationsSuite();
beforeEach(async () => {
	await clearCreations();
	await db.LoadoutPresetsModel.deleteMany({});
	await db.LoadoutUndoModel.deleteMany({});
});

const BAT_ONLY: Loadout["Payload"] = {
	...STOCK_SCOUT_PAYLOAD,
	held: "melee",
	items: [{ defindex: 0, slot: "melee" }],
};
const PRESET = 1;
/** Longer than a draft that nothing wears is kept. */
const OLD = new Date(Date.now() - 40 * 86_400_000);

const now = async (user: SessionUser, preset = PRESET) =>
	(
		await ok<PresetLoadouts>(
			await call("GET", `/active/presets/${preset}`, user)
		)
	).loadouts;
const pick = async (
	user: SessionUser,
	payload: Loadout["Payload"],
	preset = PRESET
) =>
	ok(await call("PUT", `/active/presets/${preset}`, user, { body: payload }));
const wear = (user: SessionUser, wears: Wear[], preset = PRESET) =>
	call("PUT", `/active/presets/${preset}/wear`, user, { body: { wears } });
const mine = async (user: SessionUser) =>
	(await ok<Page>(await call("GET", "/mine", user))).items
		.map(({ slug }) => slug)
		.toSorted();

/** A player with picks in preset B that began with a saved loadout and were
 * never saved, long ago. */
async function picker() {
	const user = await makeUser();
	const saved = await saveLoadout(user, {
		name: "Mine",
		visibility: "private",
	});
	await ok(await wear(user, [{ class: "scout", slug: saved.slug }]));
	await pick(user, BAT_ONLY);
	const [draft] = await now(user);
	if (!draft) {
		throw new Error("The preset wears nothing");
	}
	expect(draft.saved).toMatchObject({ changed: true, slug: saved.slug });
	await db.Tf2CreationModel.collection.updateOne(
		{ slug: draft.slug },
		{ $set: { updatedAt: OLD } }
	);
	return { draft, saved, user };
}

const CHANGES = [
	["Clear", "DELETE", `/${PRESET}`, undefined],
	["Delete", "DELETE", `/presets/${PRESET}`, undefined],
	["a copy over it", "POST", "/presets/copy", { from: 0, to: [PRESET] }],
] as const;

describe("unsaved picks in a change of whole presets", () => {
	test.each(CHANGES)("%s keeps them", async (_name, method, path, body) => {
		const { draft, saved, user } = await picker();
		const done = await callPresets<PresetUndo>(user, method, path, body);
		const both = [draft.slug, saved.slug].toSorted();
		expect(await mine(user)).toEqual(both);
		// A new draft clears away the old ones that nothing wears.
		await pick(user, SOLDIER_PAYLOAD, 2);
		expect(await mine(user)).toEqual(both);

		await callPresets(user, "POST", "/presets/undo", { undoId: done.undoId });
		expect(await now(user)).toEqual([draft]);
		expect(await mine(user)).toEqual([saved.slug]);
		const { payload } = await ok<Detail>(
			await call("GET", `/${saved.slug}`, user)
		);
		expect(payload).toEqual(STOCK_SCOUT_PAYLOAD);
	});

	test("Undo keeps the picks made after the change", async () => {
		const { draft, saved, user } = await picker();
		const done = await callPresets<PresetUndo>(user, "DELETE", `/${PRESET}`);
		await pick(user, SOLDIER_PAYLOAD);
		const [later] = await now(user);
		await callPresets(user, "POST", "/presets/undo", { undoId: done.undoId });
		expect(await now(user)).toEqual([draft]);
		expect(await mine(user)).toEqual(
			[later?.slug ?? "", saved.slug].toSorted()
		);
	});

	test("a duplicate still knows the saved loadout they began with", async () => {
		const { draft, saved, user } = await picker();
		const { id } = await callPresets<LoadoutPresetView>(
			user,
			"POST",
			`/presets/${PRESET}/duplicate`
		);
		expect(await now(user, id)).toEqual([draft]);
		// The other preset wears them still: nothing to list.
		await callPresets(user, "DELETE", `/${PRESET}`);
		expect(await mine(user)).toEqual([saved.slug]);
		expect(await now(user, id)).toEqual([draft]);
	});
});

test("a deleted preset takes no loadout", async () => {
	const user = await makeUser();
	const { slug } = await saveLoadout(user);
	await callPresets(user, "DELETE", `/presets/${PRESET}`);
	const tries: Wear[] = [
		{ class: "scout", slug: null },
		{ class: "scout", slug },
		{ payload: SOLDIER_PAYLOAD },
	];
	for (const one of tries) {
		// biome-ignore lint/performance/noAwaitInLoops: one request after the other
		await expectError(await wear(user, [one]), 404, "PRESET_NOT_FOUND");
	}
	expect(await db.Tf2ActiveLoadoutModel.countDocuments({})).toBe(0);
	expect(await db.Tf2CreationModel.countDocuments({})).toBe(1);
});

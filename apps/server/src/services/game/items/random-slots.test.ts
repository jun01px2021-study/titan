// "Random Item" loadout slots end to end (owner bug: random slots did not
// work): the website rolls a slot the moment it is set to random and raises
// the player's `loadout` rev, favourites added or removed later fill the slot
// without a reconnect, the connect roll works whenever the session starts,
// the website shows the rolled item and warns about an empty pool, and every
// slot's category matches the same item types for equip and for the roll.
// The Title slot is never random and takes "Player Title" items only (#945).
//
// Run: bun test src/services/game/items/random-slots.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import type {
	LoadoutResponse,
	LoadoutSlotResponse,
} from "@hype/contracts/inventory";
import { isMiniHatSlot } from "@hype/contracts/mini-hats";
import { NAME_TAG_SLOT_KEY } from "@hype/contracts/name-tags";
import { PET_SLOT_KEY } from "@hype/contracts/pets";
import {
	TITLE_ITEM_TYPE,
	TITLE_SLOT_ID,
	TITLE_SLOT_KEY,
} from "@hype/contracts/player-titles";
import { WORN_MEDAL_SLOT_KEY } from "@hype/contracts/worn-medals";
import {
	GameLoadoutRollModel,
	GamePlayerRevModel,
	GameRateWindowModel,
	InventoryItemModel,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import { LOADOUT_SLOTS, LoadoutSectionSchema } from "@hype/game-contract";

import type { App } from "../../../app";
import {
	fitsSlot,
	ITEM_CATEGORIES,
	LOADOUT_SLOT_BY_ID,
	slotsForType,
	LOADOUT_SLOTS as WEB_SLOTS,
} from "../../inventory";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";

const A = "76561198000004321";
const B = "76561198000000001";
/** `items.equip` limit per player and minute (game-contract domains/items.ts). */
const EQUIP_PER_MINUTE = 60;

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["GameLoadoutRoll", "LoadoutSlot"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/* --------------------------------- helpers --------------------------------- */

/** A website session cookie for the player the sim created. */
async function webUser(steamId: string) {
	const { auth } = await import("../../../services");
	const { ENV } = await import("../../../env.server");
	const profile = await ProfileModel.findOne({ steamId }).lean();
	const ctx = await auth.$context;
	const session = await ctx.internalAdapter.createSession(
		String(profile?.userId)
	);
	const sig = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	const headers = {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${sig}`)}`,
		origin: new URL(ENV.BETTER_AUTH_URL).origin,
	};
	return async <T>(
		method: string,
		path: string,
		body?: unknown,
		status = 200
	) => {
		const res = await app.request(`/api/inventory${path}`, {
			body: body === undefined ? undefined : JSON.stringify(body),
			headers:
				body === undefined
					? headers
					: { ...headers, "content-type": "application/json" },
			method,
		});
		expect(res.status).toBe(status);
		return (await res.json()) as T;
	};
}

let legacy = 7000;

/** A store item of `type`, given to `steamId` (favourite unless told otherwise). */
async function own(
	steamId: string,
	type: string,
	{ favourite = true }: { favourite?: boolean } = {}
) {
	legacy += 1;
	const item = await StoreItemModel.create({
		function: `fn-${legacy}`,
		legacyId: legacy,
		name: `${type} ${legacy}`,
		price: 0,
		quality: "Rare",
		type,
	});
	const profile = await ProfileModel.findOne({ steamId }).lean();
	const row = await InventoryItemModel.create({
		favourite,
		itemId: item._id,
		steamId,
		userId: profile?.userId,
	});
	return {
		inventoryId: String(row._id),
		itemId: String(item._id),
		ref: String(legacy),
	};
}

async function joined(sim: SimServer, ...steamIds: string[]) {
	for (const id of steamIds) {
		sim.connect(id);
	}
	await sim.flush();
}

async function gameSlot(sim: SimServer, key: string) {
	const snap = await sim.snapshot(A, { sections: ["loadout"] });
	const sections = snap.body?.sections as Record<string, unknown>;
	return LoadoutSectionSchema.parse(sections.loadout).slots[key];
}

const loadoutRev = async (steamId: string) =>
	(
		(await GamePlayerRevModel.findOne({ steamId }).lean()) as {
			revs?: Record<string, string>;
		} | null
	)?.revs?.loadout ?? null;

const webSlot = (loadout: LoadoutResponse, preset: number, slot: number) =>
	loadout.presets[preset]?.slots.find((s) => s.slot === slot);

/* ---------------------------------- website -------------------------------- */

describe("website Random Item", () => {
	test("rolls at once, the game sees the item and the loadout rev is raised", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const trails = [await own(A, "Trail"), await own(A, "Trail")];
		await own(A, "Emote");
		await own(A, "Trail", { favourite: false });
		const call = await webUser(A);
		expect(await loadoutRev(A)).toBeNull();

		const put = await call<LoadoutSlotResponse>("PUT", "/loadout/0/16", {
			random: true,
		});
		expect(put.slot).toMatchObject({ poolSize: 2, random: true, slot: 16 });
		const rolled = put.slot.rolled?.itemId;
		expect(rolled).toBeDefined();
		expect(trails.map((t) => t.itemId)).toContain(rolled ?? "");

		const roll = await GameLoadoutRollModel.findOne({ slot: "0:trail" }).lean();
		expect(roll?.eventId).toBe("website");
		expect(await loadoutRev(A)).not.toBeNull();
		const inGame = await gameSlot(sim, "trail");
		expect(inGame).toMatchObject({ random: true });
		expect(inGame?.itemRef).toBe(
			trails.find((t) => t.itemId === put.slot.rolled?.itemId)?.ref
		);

		const loadout = await call<LoadoutResponse>("GET", "/loadout");
		expect(webSlot(loadout, 0, 16)).toMatchObject({
			poolSize: 2,
			random: true,
			rolled: { itemId: put.slot.rolled?.itemId },
		});
		// Every other slot carries no random details.
		expect(webSlot(loadout, 0, 10)).toMatchObject({
			poolSize: null,
			random: false,
			rolled: null,
		});
	});

	test("an empty pool reports poolSize 0, and a favourite added later fills the slot", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A, B);
		await own(B, "Badge"); // another player's favourite never counts
		const call = await webUser(A);

		const put = await call<LoadoutSlotResponse>("PUT", "/loadout/0/10", {
			random: true,
		});
		expect(put.slot).toMatchObject({ poolSize: 0, random: true, rolled: null });
		expect(await gameSlot(sim, "badge")).toMatchObject({
			itemRef: "",
			random: true,
		});

		const badge = await own(A, "Badge", { favourite: false });
		await call("POST", `/items/${badge.inventoryId}/favourite`, {
			favourite: true,
		});
		expect(await gameSlot(sim, "badge")).toMatchObject({
			itemRef: badge.ref,
			random: true,
		});
		const loadout = await call<LoadoutResponse>("GET", "/loadout");
		expect(webSlot(loadout, 0, 10)).toMatchObject({
			poolSize: 1,
			rolled: { itemId: badge.itemId },
		});

		// Unfavouriting the rolled item (speed favourite) empties the slot again.
		await call("POST", "/items/favourite", {
			favourite: false,
			itemId: badge.itemId,
		});
		expect(await gameSlot(sim, "badge")).toMatchObject({ itemRef: "" });
		expect(
			webSlot(await call<LoadoutResponse>("GET", "/loadout"), 0, 10)
		).toMatchObject({ poolSize: 0, rolled: null });
	});
});

/* ----------------------------------- game ---------------------------------- */

describe("game rolls", () => {
	test("a favourite set in game fills an empty random slot and replaces an unfavourited roll", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const equip = sim.emit("items.equip", A, { random: true, slot: "rem1" });
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(equip.seq))).toMatchObject({
			result: { itemRef: "", random: true },
			status: "applied",
		});

		const first = await own(A, "REM", { favourite: false });
		sim.emit("items.favourite", A, {
			favourite: true,
			inventoryId: first.inventoryId,
		});
		await sim.flush();
		expect(await gameSlot(sim, "rem1")).toMatchObject({ itemRef: first.ref });

		const second = await own(A, "REM");
		sim.emit("items.favourite", A, {
			favourite: false,
			inventoryId: first.inventoryId,
		});
		await sim.flush();
		expect(await gameSlot(sim, "rem1")).toMatchObject({ itemRef: second.ref });
	});

	test("the connect roll works when the session starts in the same batch (late session id)", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const emote = await own(A, "Emote");
		const call = await webUser(A);
		await call("PUT", "/loadout/0/2", { random: true });
		// Reconnect: titan-items emits the roll once the new session id exists,
		// so session.start and the roll reach the server in one batch.
		sim.disconnect(A);
		sim.connect(A);
		const roll = sim.emit("items.loadout.reroll", A, {});
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(roll.seq))).toMatchObject({
			result: { preset: 0, rolled: { emote1: emote.ref } },
			status: "applied",
		});
		expect(await gameSlot(sim, "emote1")).toMatchObject({
			itemRef: emote.ref,
			random: true,
		});
	});
});

/* -------------------------------- categories ------------------------------- */

describe("slot categories", () => {
	test("the website and the game contract list the same slots and categories", () => {
		const game = Object.values(LOADOUT_SLOTS)
			.map((s) => `${s.id}:${s.category}`)
			.sort();
		const web = WEB_SLOTS.map((s) => `${s.slot}:${s.category}`).sort();
		expect(web).toEqual(game);
	});

	test("every item type fits the same slots for equip and for the random pool", () => {
		for (const type of ITEM_CATEGORIES) {
			const equip = slotsForType(type).map((s) => s.slot);
			const pool = WEB_SLOTS.filter((s) => fitsSlot(type, s.category)).map(
				(s) => s.slot
			);
			// Equip is limited to equippable types; whatever it allows, the pool allows too.
			for (const slot of equip) {
				expect(pool).toContain(slot);
			}
			if (equip.length > 0) {
				expect(pool.sort()).toEqual(equip.sort());
			}
		}
	});

	test("a random roll of every slot picks the favourite of its category", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const refs = new Map<string, string>();
		for (const category of new Set(
			Object.values(LOADOUT_SLOTS).map((s) => s.category)
		)) {
			// biome-ignore lint/performance/noAwaitInLoops: fixture order matters
			refs.set(category, (await own(A, category)).ref);
		}
		// Every name tag slot (front, back and the passive ones) rolls from the
		// same pool; the front and back slots never show the same tag
		// (rolls.ts), so the pool needs a second tag.
		const tagCategory = Object.entries(LOADOUT_SLOTS).find(
			([key]) => key === NAME_TAG_SLOT_KEY.back
		)?.[1].category;
		if (!tagCategory) {
			throw new Error("the game contract lost the name tag slot");
		}
		const secondTag = (await own(A, tagCategory)).ref;
		// items.equip allows 60 per player and minute, fewer than the slots:
		// each chunk of 60 starts a fresh minute window. The title (#945; tested
		// below), the medal (medal-slot.test.ts), the pet and the mini hats
		// (mini-hats.test.ts) are never random.
		const neverRandom = [TITLE_SLOT_KEY, WORN_MEDAL_SLOT_KEY, PET_SLOT_KEY];
		const slots = Object.entries(LOADOUT_SLOTS).filter(
			([key, { id }]) => !(neverRandom.includes(key) || isMiniHatSlot(id))
		);
		for (let at = 0; at < slots.length; at += EQUIP_PER_MINUTE) {
			for (const [key, spec] of slots.slice(at, at + EQUIP_PER_MINUTE)) {
				sim.emit("items.equip", A, { random: true, slot: key });
				expect(LOADOUT_SLOT_BY_ID.get(spec.id)?.category).toBe(spec.category);
			}
			// Small batches: a request answers "send it again" for events it has no
			// time left for, and 60 at once can be too many on a busy test machine.
			// biome-ignore lint/performance/noAwaitInLoops: one minute window per chunk
			const { results } = await sim.flush({ split: 10 });
			for (const result of results.values()) {
				expect(result.status).toBe("applied");
			}
			await GameRateWindowModel.deleteMany({ key: { $regex: "^p:" } });
		}
		const roll = await run(sim);
		const tagRefs = [refs.get(tagCategory), secondTag];
		expect(roll[TITLE_SLOT_KEY]).toBeUndefined();
		for (const [key, spec] of slots) {
			if (spec.category === tagCategory) {
				expect(tagRefs).toContain(roll[key]);
				continue;
			}
			expect(`${key}=${roll[key]}`).toBe(`${key}=${refs.get(spec.category)}`);
		}
		expect(roll[NAME_TAG_SLOT_KEY.front]).not.toBe(
			roll[NAME_TAG_SLOT_KEY.back]
		);
	});
});

/* ---------------------------------- title ---------------------------------- */

describe("title slot (#945)", () => {
	test("is never random, on the website or in game", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		await own(A, TITLE_ITEM_TYPE);
		const call = await webUser(A);
		await call("PUT", `/loadout/0/${TITLE_SLOT_ID}`, { random: true }, 400);
		const row = sim.emit("items.equip", A, {
			random: true,
			slot: TITLE_SLOT_KEY,
		});
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(row.seq))).toMatchObject({
			code: "INVALID_SLOT",
			status: "rejected",
		});
		const loadout = await call<LoadoutResponse>("GET", "/loadout");
		expect(webSlot(loadout, 0, TITLE_SLOT_ID)?.random).toBe(false);
		expect(await run(sim)).not.toHaveProperty(TITLE_SLOT_KEY);
	});

	test("takes Player Title items only", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const title = await own(A, TITLE_ITEM_TYPE);
		const hud = await own(A, "Hud Title");
		const call = await webUser(A);
		const options = await call<{ items: { itemId: string }[] }>(
			"GET",
			`/loadout/options?category=${encodeURIComponent(TITLE_ITEM_TYPE)}`
		);
		expect(options.items.map((i) => i.itemId)).toEqual([title.itemId]);
		await call(
			"PUT",
			`/loadout/0/${TITLE_SLOT_ID}`,
			{ inventoryId: hud.inventoryId },
			400
		);
		const put = await call<LoadoutSlotResponse>(
			"PUT",
			`/loadout/0/${TITLE_SLOT_ID}`,
			{ inventoryId: title.inventoryId }
		);
		expect(put.slot.item?.itemId).toBe(title.itemId);
		expect(await gameSlot(sim, TITLE_SLOT_KEY)).toMatchObject({
			itemRef: title.ref,
			random: false,
		});
	});
});

/** Re-roll every random slot of the active preset and return the result. */
async function run(sim: SimServer): Promise<Record<string, string>> {
	const row = sim.emit("items.loadout.reroll", A, {});
	const { results } = await sim.flush();
	const result = results.get(sim.eventId(row.seq))?.result as
		| { rolled?: Record<string, string> }
		| undefined;
	return result?.rolled ?? {};
}

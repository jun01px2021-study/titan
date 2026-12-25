// `store.buddy` (#935): the two players of a used Buddy Bond get the XP bonus on
// that server while the game says they are together, and nobody else does.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { BuddyBondModel, GameEventModel, ProfileModel } from "@hype/db";
import {
	BUDDY_BOND_FUNCTION,
	BUDDY_BOND_MAX_SECONDS,
	BUDDY_BOND_NEAR_SECONDS,
} from "@hype/game-contract";

import type { App } from "../../../app";
import type { ObjectId } from "../core/types";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { BUDDY_BOND_PCT, buddyBondPct } from "./buddy-active";
import {
	A,
	B,
	give,
	only,
	profileOf,
	resetStore,
	STORE_MODELS,
	seedItems,
} from "./test-kit";

const C = "76561198000000002";
const BOND = 5062;
const OTHER = 4994;

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(resetStore);

/** Three players on one server, A with `copies` Buddy Bonds and another item. */
async function setup(copies = 1) {
	const ids = await seedItems([
		{ function: BUDDY_BOND_FUNCTION, legacyId: BOND, type: "Consumable" },
		{ function: "Item_Nuke", legacyId: OTHER, type: "Consumable" },
	]);
	const sim = await createSimServer(app);
	for (const steamId of [A, B, C]) {
		sim.connect(steamId);
	}
	// More than 2 sessions need a heartbeat to corroborate presence (§5.4).
	await sim.heartbeat();
	await sim.flush();
	await give(A, ids.get(BOND), copies);
	await give(A, ids.get(OTHER), 1);
	return sim;
}

/** A uses one copy; the event id of the consume. */
async function start(sim: SimServer, legacyId = BOND): Promise<string> {
	const row = sim.emit(
		"store.consume",
		A,
		{ itemRef: String(legacyId), slot: 1 },
		{ immediate: true }
	);
	const { results } = await sim.flush();
	expect(only(results, sim, row.seq).status).toBe("applied");
	return sim.eventId(row.seq);
}

async function report(
	sim: SimServer,
	consumeEventId: string,
	near = true,
	{ buddySteamId = B, from = A } = {}
) {
	const row = sim.emit("store.buddy", from, {
		buddySteamId,
		consumeEventId,
		near,
	});
	const { results } = await sim.flush();
	return only(results, sim, row.seq);
}

/** The bonus of a player on this server, `seconds` from now. */
async function pct(sim: SimServer, steamId: string, seconds = 0) {
	const userId = (await profileOf(steamId))?.userId;
	if (!userId) {
		throw new Error(`No account for ${steamId}`);
	}
	return await buddyBondPct(
		{
			occurredAt: new Date(Date.now() + seconds * 1000),
			server: { _id: sim.serverId as unknown as ObjectId },
		},
		String(userId)
	);
}

describe("store.buddy (#935)", () => {
	test("both get the bonus while they are together, nobody else does", async () => {
		const sim = await setup();
		const consumeEventId = await start(sim);
		expect(await pct(sim, A)).toBe(0);
		expect((await report(sim, consumeEventId)).status).toBe("applied");
		expect(BUDDY_BOND_PCT).toBe(25);
		expect(await pct(sim, A)).toBe(BUDDY_BOND_PCT);
		expect(await pct(sim, B)).toBe(BUDDY_BOND_PCT);
		expect(await pct(sim, C)).toBe(0);
		// A report counts for a short time, so a server that goes quiet ends it.
		expect(await pct(sim, A, BUDDY_BOND_NEAR_SECONDS + 5)).toBe(0);

		const apart = await report(sim, consumeEventId, false);
		expect(apart.status).toBe("applied");
		expect(await pct(sim, A, 5)).toBe(0);
		expect(await pct(sim, B, 5)).toBe(0);
		expect(await BuddyBondModel.countDocuments()).toBe(1);
	});

	test("two bonds do not add up, and it counts on its own server only", async () => {
		const sim = await setup(2);
		await report(sim, await start(sim));
		await report(sim, await start(sim), true, { buddySteamId: C });
		expect(await BuddyBondModel.countDocuments()).toBe(2);
		expect(await pct(sim, A)).toBe(BUDDY_BOND_PCT);
		expect(await pct(await createSimServer(app), A)).toBe(0);
	});

	test("needs the player's own Buddy Bond and the same teammate", async () => {
		const sim = await setup(2);
		const nuke = await start(sim, OTHER);
		expect((await report(sim, nuke)).code).toBe("BUDDY_NOT_FOUND");
		const consumeEventId = await start(sim);
		const wrong = [
			{ buddySteamId: C, from: B },
			{ buddySteamId: A, from: A },
		];
		for (const who of wrong) {
			// biome-ignore lint/performance/noAwaitInLoops: one event after the other
			const out = await report(sim, consumeEventId, true, who);
			expect(out.status).toBe("rejected");
		}
		expect((await report(sim, consumeEventId)).status).toBe("applied");
		expect(
			(await report(sim, consumeEventId, true, { buddySteamId: C })).code
		).toBe("BUDDY_NOT_FOUND");
		expect(await pct(sim, C)).toBe(0);

		const refunded = await start(sim);
		sim.emit("store.consume.undelivered", A, { consumeEventId: refunded });
		await sim.flush();
		expect((await report(sim, refunded)).code).toBe("BUDDY_NOT_FOUND");
	});

	test("a second account of the same player is no buddy", async () => {
		const sim = await setup();
		const consumeEventId = await start(sim);
		const me = await profileOf(A);
		await ProfileModel.collection.updateOne(
			{ steamId: B },
			{ $set: { userId: me?.userId } }
		);
		expect((await report(sim, consumeEventId)).code).toBe("BUDDY_NOT_FOUND");
		expect(await pct(sim, A)).toBe(0);
	});

	test("ends 3 hours after the use at the latest", async () => {
		const sim = await setup();
		const consumeEventId = await start(sim);
		await GameEventModel.updateOne(
			{ installId: sim.installId, seq: Number(consumeEventId.split(":")[1]) },
			{
				$set: {
					appliedAt: new Date(
						Date.now() - (BUDDY_BOND_MAX_SECONDS + 60) * 1000
					),
				},
			}
		);
		expect((await report(sim, consumeEventId)).code).toBe("BUDDY_EXPIRED");
		expect(await pct(sim, A)).toBe(0);
	});
});

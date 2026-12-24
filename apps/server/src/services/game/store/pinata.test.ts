// The Piñata's fixed total (#1770): 8 gems and 1,200 XP, whoever picks the
// pieces up, whatever boosts they have, and the rest to the player who hung it.
// Never more or less: extra, repeated and late pickups, a player who leaves, a
// map change, a refund and a repeated payout are covered here.
//
// Run: bun test src/services/game/store/pinata.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { readFileSync } from "node:fs";
import { join as path } from "node:path";

import {
	PINATA_BADGE_XP,
	PINATA_BADGES,
	PINATA_FUNCTION,
	PINATA_GAP_SECONDS,
	PINATA_GEMS,
	PINATA_GOLD,
	PINATA_LIFETIME_SECONDS,
	PINATA_PICKUP_SECONDS,
	PINATA_SETTLE_SECONDS,
	PINATA_TEXT,
	PINATA_TOTAL_TEXT,
	PINATA_XP,
} from "@hype/contracts/pinata";
import {
	GameEventModel,
	GamePinataModel,
	LedgerEntryModel,
	ProfileModel,
} from "@hype/db";
import { economyLoot, type LootResult } from "@hype/game-contract";

import type { App } from "../../../app";
import { clearBoostCache } from "../economy/boosts";
import { settlePinatas } from "../economy/pinata";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import {
	A,
	B,
	give,
	type ItemId,
	join,
	only,
	owned,
	profileOf,
	resetStore,
	STORE_MODELS,
	seedItems,
} from "./test-kit";

const C = "76561198000000002";
const PINATA = 4001;

let app: App;
let item: ItemId;

setDefaultTimeout(30_000);

beforeAll(async () => {
	// Boosts on: they must not change what a Piñata gives.
	app = await setupGameTests([...STORE_MODELS], { rewardPlugins: true });
}, 120_000);

beforeEach(async () => {
	await resetStore();
	clearBoostCache();
	const ids = await seedItems([
		{
			function: PINATA_FUNCTION,
			legacyId: PINATA,
			name: "Piñata",
			price: 7999,
			quality: "Epic",
			type: "Consumable",
		},
	]);
	item = ids.get(PINATA);
});

/** A server with these players, the first of whom owns a Piñata. */
async function serverWith(...steamIds: string[]): Promise<SimServer> {
	const sim = await createSimServer(app);
	for (const id of steamIds) {
		sim.connect(id);
	}
	// More than 2 sessions need a heartbeat to corroborate presence (§5.4).
	await sim.heartbeat();
	await sim.flush();
	await give(steamIds[0] as string, item, 1);
	return sim;
}

/** `steamId` uses one; returns the id of the event. */
async function hang(sim: SimServer, steamId = A): Promise<string> {
	const row = sim.emit(
		"store.consume",
		steamId,
		{ itemRef: String(PINATA), slot: 1 },
		{ immediate: true }
	);
	const { results } = await sim.flush();
	expect(only(results, sim, row.seq).status).toBe("applied");
	return sim.eventId(row.seq);
}

const piece = (sim: SimServer, steamId: string, kind: "gems" | "xpBadge") =>
	sim.emit("economy.loot", steamId, { kind, source: "pinata" });

/** `steamId` picks up `n` pieces; the results, in order. */
async function grab(
	sim: SimServer,
	steamId: string,
	kind: "gems" | "xpBadge",
	n: number
) {
	const rows = Array.from({ length: n }, () => piece(sim, steamId, kind));
	const { results } = await sim.flush();
	return rows.map((row) => only(results, sim, row.seq));
}

const settle = () =>
	settlePinatas(new Date(Date.now() + (PINATA_SETTLE_SECONDS + 5) * 1000));

async function holds(steamId: string) {
	const profile = await profileOf(steamId);
	return { gems: profile?.gems ?? 0, xp: profile?.score ?? 0 };
}

const EMPTY = { gems: 0, xp: 0 };
const TOTAL = { gems: PINATA_GEMS, xp: PINATA_XP };

describe("the total of a Piñata (#1770)", () => {
	test("several players share exactly the total; one piece more is refused", async () => {
		const sim = await serverWith(A, B, C);
		await hang(sim);
		const taken = [
			...(await grab(sim, B, "gems", 5)),
			...(await grab(sim, C, "gems", 3)),
			...(await grab(sim, B, "xpBadge", 2)),
			...(await grab(sim, C, "xpBadge", 4)),
		];
		expect(taken.map((r) => r.status)).toEqual(taken.map(() => "applied"));
		const granted = taken.map((r) => (r.result as LootResult).granted);
		expect(granted[0]).toMatchObject({ gems: 1, luckycoins: 0, xp: 0 });
		expect(granted.at(-1)).toMatchObject({ gems: 0, xp: PINATA_BADGE_XP });

		for (const kind of ["gems", "xpBadge"] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: two pickups in order
			const [extra] = await grab(sim, B, kind, 1);
			expect(extra).toMatchObject({
				code: "PINATA_EMPTY",
				status: "rejected",
			});
		}
		expect(await holds(B)).toEqual({ gems: 5, xp: 2 * PINATA_BADGE_XP });
		expect(await holds(C)).toEqual({ gems: 3, xp: 4 * PINATA_BADGE_XP });
		expect(await settle()).toBe(1);
		expect(await holds(A)).toEqual(EMPTY);
	});

	test("nobody picks anything up: the player who hung it gets all, once", async () => {
		const sim = await serverWith(A);
		await hang(sim);
		expect(await settlePinatas()).toBe(0);
		expect(await holds(A)).toEqual(EMPTY);
		const runs = await Promise.all([settle(), settle(), settle()]);
		expect(runs.reduce((sum, n) => sum + n, 0)).toBe(1);
		expect(await settle()).toBe(0);
		expect(await holds(A)).toEqual(TOTAL);
		const row = await GamePinataModel.findOne().lean();
		expect(row?.settledAt).not.toBeNull();
		expect(row?.expiresAt).not.toBeNull();
		const paid = await LedgerEntryModel.find({
			reason: "site:loot:pinata",
		}).lean();
		expect(paid).toHaveLength(1);
	});

	test("the player leaves and the map changes: the rest still reaches them", async () => {
		const sim = await serverWith(A, B);
		await hang(sim);
		await grab(sim, B, "gems", 3);
		await grab(sim, B, "xpBadge", 1);
		sim.disconnect(A);
		sim.mapChange("cp_dustbowl");
		await sim.flush();
		expect(await settle()).toBe(1);
		expect(await holds(B)).toEqual({ gems: 3, xp: PINATA_BADGE_XP });
		expect(await holds(A)).toEqual({
			gems: PINATA_GEMS - 3,
			xp: PINATA_XP - PINATA_BADGE_XP,
		});
		// Bought with credits, so no gem of it can be withdrawn (#524).
		for (const id of [A, B]) {
			// biome-ignore lint/performance/noAwaitInLoops: two reads in order
			expect((await profileOf(id))?.gemsWithdrawable).toBe(0);
		}
		// A pickup that arrives after the payout adds nothing.
		const [late] = await grab(sim, B, "gems", 1);
		expect(late?.code).toBe("PINATA_EMPTY");
		expect((await holds(B)).gems).toBe(3);
	});

	test("the same pickup sent several times counts once", async () => {
		const sim = await serverWith(A, B);
		await hang(sim);
		piece(sim, B, "gems");
		piece(sim, B, "xpBadge");
		await sim.flush({ concurrent: 3 });
		await sim.drain();
		expect(await holds(B)).toEqual({ gems: 1, xp: PINATA_BADGE_XP });
		expect(await GamePinataModel.findOne().lean()).toMatchObject({
			gemsLeft: PINATA_GEMS - 1,
			xpBadgesLeft: PINATA_BADGES - 1,
		});
	});

	test("a rebirth changes neither a badge nor the rest", async () => {
		const sim = await serverWith(A, B);
		await ProfileModel.updateMany({}, { $set: { "rebirth.count": 3 } });
		await hang(sim);
		await grab(sim, B, "xpBadge", 1);
		await settle();
		expect((await holds(B)).xp).toBe(PINATA_BADGE_XP);
		expect((await holds(A)).xp).toBe(PINATA_XP - PINATA_BADGE_XP);
	});

	test("the hourly limits neither stop its pieces nor count them", async () => {
		const sim = await serverWith(A, B);
		await hang(sim);
		const at = new Date(Date.now() - 10 * 60_000);
		// Well above the gem cap, so the test does not pin the cap itself.
		await GameEventModel.insertMany(
			Array.from({ length: 2000 }, (_, i) => ({
				class: "value",
				eventId: `seed:${i + 1}`,
				expiresAt: new Date(Date.now() + 86_400_000),
				installId: "seed",
				occurredAt: at,
				payload: { kind: "gems", source: "death" },
				payloadHash: `seed${i + 1}`,
				receivedAt: at,
				seq: i + 1,
				serverId: sim.serverId,
				status: "applied",
				steamId: B,
				type: economyLoot.type,
			}))
		);
		const usual = sim.emit("economy.loot", B, {
			kind: "gems",
			source: "death",
		});
		const { results } = await sim.flush();
		expect(only(results, sim, usual.seq).code).toBe("LOOT_CAP");
		const [gem] = await grab(sim, B, "gems", 1);
		expect(gem?.status).toBe("applied");
	});

	test("without a Piñata on this server there is nothing to pick up", async () => {
		const sim = await serverWith(A);
		const other = await serverWith(B);
		await hang(sim);
		const [gem] = await grab(other, B, "gems", 1);
		expect(gem?.code).toBe("PINATA_EMPTY");
		expect(await holds(B)).toEqual(EMPTY);
	});
});

describe("a Piñata that could not hang (#1770)", () => {
	async function refund(sim: SimServer, consumeEventId: string) {
		const row = sim.emit(
			"store.consume.undelivered",
			A,
			{ consumeEventId, reason: "no room" },
			{ immediate: true }
		);
		const { results } = await sim.flush();
		return only(results, sim, row.seq);
	}

	test("the item comes back and the total is not paid", async () => {
		const sim = await serverWith(A);
		const id = await hang(sim);
		expect(await owned(A, item)).toBe(0);
		expect((await refund(sim, id)).status).toBe("applied");
		expect(await owned(A, item)).toBe(1);
		expect(await settle()).toBe(0);
		expect(await holds(A)).toEqual(EMPTY);
	});

	test("one that gave a piece, or was paid out, cannot come back", async () => {
		const sim = await serverWith(A, B);
		const id = await hang(sim);
		await grab(sim, B, "gems", 1);
		expect((await refund(sim, id)).code).toBe("NOT_REFUNDABLE");
		await settle();
		expect((await refund(sim, id)).code).toBe("NOT_REFUNDABLE");
		expect(await owned(A, item)).toBe(0);
		expect((await holds(A)).gems + (await holds(B)).gems).toBe(PINATA_GEMS);
	});

	test("a player who joins later still shares it", async () => {
		const sim = await serverWith(A);
		await hang(sim);
		await join(sim, B);
		const [gem] = await grab(sim, B, "gems", 1);
		expect(gem?.status).toBe("applied");
	});
});

describe("the plugin and the shop say the same (#1770)", () => {
	const SCRIPTING = path(
		import.meta.dir,
		"../../../../../..",
		"game/tf/addons/sourcemod/scripting"
	);
	const read = (file: string) => readFileSync(path(SCRIPTING, file), "utf8");
	const define = (source: string, name: string) =>
		source.match(new RegExp(`#define ${name}\\s+("[^"]*"|[\\d.]+)`, "u"))?.[1];

	test("the pieces it spills", () => {
		const supply = read("titan-supply/globals.sp");
		expect(Number(define(supply, "PINATA_GEMS"))).toBe(PINATA_GEMS);
		expect(Number(define(supply, "PINATA_GOLD"))).toBe(PINATA_GOLD);
		expect(Number(define(supply, "PINATA_BADGES"))).toBe(PINATA_BADGES);
	});

	test("its times: the pieces of one are gone before the next hangs", () => {
		const pinata = read("titan-consumables/pinata.sp");
		expect(Number(define(pinata, "PINATA_LIFETIME"))).toBe(
			PINATA_LIFETIME_SECONDS
		);
		expect(Number(define(pinata, "PINATA_GAP"))).toBe(PINATA_GAP_SECONDS);
		expect(PINATA_LIFETIME_SECONDS + PINATA_PICKUP_SECONDS).toBeLessThan(
			PINATA_GAP_SECONDS
		);
		expect(define(pinata, "PINATA_TOTAL")).toBe(`"${PINATA_TOTAL_TEXT}"`);
	});

	test("the item's text names every number", () => {
		for (const part of [
			"8 gems",
			"1,200 XP",
			"6 badges of 200 XP",
			"3 gold bars",
		]) {
			expect(PINATA_TEXT).toContain(part);
		}
	});
});

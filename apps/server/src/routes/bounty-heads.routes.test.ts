// The trophy shelf (/api/bounty-heads) and the one-time gift of the heads
// claimed before a head was an item (#52, services/bounty-heads/backfill.ts).
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import type { TrophyShelf } from "@hype/contracts/bounty-head";

const { call, mongoose, signIn } = await import("./titles.harness");
const {
	GameBountyModel,
	GameInstallModel,
	GamePlayerLookModel,
	GameServerModel,
	InventoryItemModel,
} = await import("@hype/db");
const { backfillBountyHeads } = await import(
	"../services/bounty-heads/backfill"
);

const { headVictims, lastWornHeads } = await import(
	"../services/bounty-heads/view"
);
const { invalidateStoreCatalog } = await import(
	"../services/inventory/catalog-cache"
);
const { listInventory } = await import("../services/inventory/queries");

const HAT = { def: 378, model: "player/items/soldier/hat", quality: 6 };
const INSTALL = "install-heads-1";

beforeAll(async () => {
	// The unique index that makes a claim give one head.
	await InventoryItemModel.syncIndexes();
});

beforeEach(async () => {
	await Promise.all([
		GameBountyModel.deleteMany({}),
		GameInstallModel.deleteMany({}),
		GamePlayerLookModel.deleteMany({}),
		InventoryItemModel.deleteMany({}),
	]);
});

/** One paid bounty of a kill. */
const claimed = (
	hunter: string,
	victim: string,
	event: string,
	amountCents: number,
	day = 21
) => ({
	amountCents,
	claimedAt: new Date(Date.UTC(2026, 11, day)),
	claimedBySteamId: hunter,
	claimEventId: event,
	head: { class: "soldier", items: [HAT], team: "red" as const },
	placedAt: new Date(Date.UTC(2026, 11, 20)),
	placerSteamId: "76561198200009009",
	status: "claimed" as const,
	targetSteamId: victim,
});

const shelfOf = async (steamId: string, as?: { cookie: string }) => {
	const res = await call("GET", `/api/bounty-heads/players/${steamId}`, as);
	expect(res.status).toBe(200);
	return (await res.json()) as TrophyShelf;
};

describe("bounty heads claimed before the item", () => {
	test("a dry run counts, a run gives one head per kill, a second gives none", async () => {
		const hunter = await signIn();
		const victim = await signIn();
		const shy = await signIn("user", { settings: { privateProfile: true } });
		const serverId = new mongoose.Types.ObjectId();
		await GameServerModel.collection.insertOne({
			_id: serverId,
			ip: "127.0.0.1",
			name: "Titan Test",
			port: 27_015,
		});
		await GameInstallModel.collection.insertOne({
			installId: INSTALL,
			serverId,
		});
		await GameBountyModel.create([
			claimed(hunter.steamId, victim.steamId, `${INSTALL}:1`, 300),
			claimed(hunter.steamId, victim.steamId, `${INSTALL}:1`, 200),
			claimed(hunter.steamId, shy.steamId, "gone:7", 100, 22),
			// A hunter without an account here.
			claimed("76561198999999998", victim.steamId, `${INSTALL}:2`, 100),
		]);

		const counts = { claims: 3, given: 2, held: 0, hunters: 1, noAccount: 1 };
		expect(await backfillBountyHeads({ write: false })).toEqual(counts);
		expect(await InventoryItemModel.countDocuments({})).toBe(0);
		expect(await backfillBountyHeads({ write: true })).toEqual(counts);
		expect(await backfillBountyHeads({ write: true })).toEqual({
			...counts,
			given: 0,
			held: 2,
			hunters: 0,
		});

		const shelf = await shelfOf(hunter.steamId);
		expect(shelf.total).toBe(2);
		// Newest first; a private profile leaves the bare class head.
		expect(shelf.heads.map((row) => row.head)).toMatchObject([
			{ amountCents: 100, class: "soldier", items: [], server: null },
			{
				amountCents: 500,
				items: [{ def: 378 }],
				server: { id: String(serverId), name: "Titan Test" },
				victim: { steamId: victim.steamId },
			},
		]);
	});

	test("hiding the look later clears it from a head already taken", async () => {
		const hunter = await signIn();
		const victim = await signIn();
		await GameBountyModel.create([
			claimed(hunter.steamId, victim.steamId, "gone:1", 300),
		]);
		await backfillBountyHeads({ write: true });
		expect((await shelfOf(hunter.steamId)).heads[0]?.head.items).toHaveLength(
			1
		);
		await GamePlayerLookModel.create({
			hidden: true,
			looks: {},
			steamId: victim.steamId,
		});
		expect((await shelfOf(hunter.steamId)).heads[0]?.head.items).toEqual([]);
	});
});

describe("where a head is drawn", () => {
	test("each inventory tile has its own head, a grouped tile its first copy's", async () => {
		const hunter = await signIn();
		const [one, two] = [await signIn(), await signIn()];
		await GameBountyModel.create([
			claimed(hunter.steamId, one.steamId, "gone:1", 300),
			{
				...claimed(hunter.steamId, two.steamId, "gone:2", 200, 22),
				head: { class: "spy", items: [], team: "blu" as const },
			},
		]);
		await backfillBountyHeads({ write: true });
		invalidateStoreCatalog();
		const list = async (mode: "group" | "inspect") => {
			const page = await listInventory(hunter.userId, {
				limit: 20,
				mode,
				order: 4,
				page: 1,
			});
			return page.items.map((row) => [row.count, row.head?.class]);
		};
		expect((await list("inspect")).sort()).toEqual([
			[1, "soldier"],
			[1, "spy"],
		]);
		const [grouped] = await list("group");
		expect(grouped?.[0]).toBe(2);
		expect(["soldier", "spy"]).toContain(grouped?.[1] as string);
	});

	test("a living player's head: newest class, bare when hidden, none unseen", async () => {
		const look = (day: number) => ({
			at: new Date(Date.UTC(2026, 11, day)),
			items: [HAT],
			team: "red" as const,
		});
		const [open, shy, unseen] = [
			"76561198200009101",
			"76561198200009102",
			"76561198200009103",
		];
		await GamePlayerLookModel.create([
			{ looks: { medic: look(3), spy: look(2) }, steamId: open },
			{ hidden: true, looks: { heavy: look(1) }, steamId: shy },
		]);
		const ids = [open, shy, unseen] as string[];
		const heads = await lastWornHeads(ids, (await headVictims(ids)).hidden);
		expect(heads.get(ids[0] as string)).toMatchObject({
			class: "medic",
			items: [{ def: 378 }],
		});
		expect(heads.get(ids[1] as string)).toMatchObject({
			class: "heavy",
			items: [],
		});
		expect(heads.has(ids[2] as string)).toBe(false);
	});
});

describe("/api/bounty-heads", () => {
	test("a private inventory keeps the shelf to its owner", async () => {
		const hunter = await signIn("user", { settings: { privateProfile: true } });
		const victim = await signIn();
		await GameBountyModel.create([
			claimed(hunter.steamId, victim.steamId, "gone:1", 300),
		]);
		await backfillBountyHeads({ write: true });
		expect(await shelfOf(hunter.steamId)).toEqual({ heads: [], total: 0 });
		expect((await shelfOf(hunter.steamId, hunter)).total).toBe(1);
	});

	test("nobody and a player without heads have an empty shelf", async () => {
		const player = await signIn();
		expect(await shelfOf(player.steamId)).toEqual({ heads: [], total: 0 });
		expect(await shelfOf("76561198999999999")).toEqual({ heads: [], total: 0 });
	});
});

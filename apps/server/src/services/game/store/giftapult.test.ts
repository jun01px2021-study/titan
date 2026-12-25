// Giftapult (#276): the API picks another present player and gives them one
// Stack of Chests roll as the user's gift; with nobody else on the server the
// consume is refused and the unit is not spent.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { InventoryItemModel } from "@hype/db";
import {
	GIFTAPULT_FUNCTION,
	SERVER_SIDE_CONSUMABLES,
	STACK_OF_CHESTS_TABLE,
	type StoreConsumeResult,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import {
	A,
	B,
	give,
	join,
	only,
	owned,
	profileOf,
	resetStore,
	STORE_MODELS,
	seedCatalog,
	seedItems,
} from "./test-kit";

const GIFTAPULT = 5090;

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(resetStore);

async function seedGiftapult() {
	const ids = await seedCatalog();
	const extra = await seedItems([
		{
			function: GIFTAPULT_FUNCTION,
			legacyId: GIFTAPULT,
			name: "Giftapult",
			quality: "Rare",
			type: "Consumable",
		},
	]);
	return new Map([...ids, ...extra]);
}

describe("Giftapult (#276)", () => {
	test("is a server-side consumable", () => {
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		expect(serverSide).toContain(GIFTAPULT_FUNCTION);
	});

	test("the gift has the hold of the used Giftapult (#483)", async () => {
		const ids = await seedGiftapult();
		const sim = await createSimServer(app);
		await join(sim, A);
		await join(sim, B);
		const [unit] = await give(A, ids.get(GIFTAPULT));
		const heldUntil = new Date(Date.now() + 3_600_000);
		await InventoryItemModel.updateOne(
			{ _id: unit },
			{ heldUntil, noResale: true }
		);
		sim.emit(
			"store.consume",
			A,
			{ itemRef: String(GIFTAPULT), slot: 1 },
			{ immediate: true }
		);
		await sim.flush();
		const { userId } = (await profileOf(B)) ?? {};
		const gifts = await InventoryItemModel.find({ userId }).lean();
		expect(gifts).toHaveLength(1);
		// And the shop rule of a repeat set crate (#2038).
		expect(gifts[0]).toMatchObject({ heldUntil, noResale: true, paidPrice: 0 });
	});

	test("gives one chest to the other present player, never the user", async () => {
		const ids = await seedGiftapult();
		const sim = await createSimServer(app);
		await join(sim, A);
		await join(sim, B);
		await give(A, ids.get(GIFTAPULT));
		const row = sim.emit(
			"store.consume",
			A,
			{ itemRef: String(GIFTAPULT), slot: 1 },
			{ immediate: true }
		);
		const { results, responses } = await sim.flush();
		const res = only(results, sim, row.seq).result as StoreConsumeResult;
		expect(res.serverSide).toBe(true);
		expect(res.grants.map((g) => g.steamId)).toEqual([B]);
		const chestIds = new Set(
			STACK_OF_CHESTS_TABLE.map((r) => String(ids.get(r.legacyId)))
		);
		expect(chestIds.has(res.grants[0]?.itemId ?? "")).toBe(true);
		expect(await owned(A, ids.get(GIFTAPULT))).toBe(0);
		// B's copy carries A's gift origin (item-cause GIFT_VIA_BY_REASON, #1351).
		const pa = await profileOf(A);
		const pb = await profileOf(B);
		const rows = await InventoryItemModel.find({ userId: pb?.userId }).lean<
			{ origin?: { giverId?: unknown; kind: string; via?: string } | null }[]
		>();
		expect(
			rows.map(({ origin: o }) =>
				o ? [o.kind, o.via, String(o.giverId)].join(":") : null
			)
		).toEqual([`gift:giftapult:${String(pa?.userId)}`]);
		expect(
			await InventoryItemModel.countDocuments({ userId: pb?.userId })
		).toBe(1);
		expect(
			responses[0]?.body?.notices?.filter(
				(n) => n.kind === "store.gift" && n.steamId === B
			)
		).toHaveLength(1);
	});

	test("nobody else here: refused and not spent", async () => {
		const ids = await seedGiftapult();
		const sim = await createSimServer(app);
		await join(sim, A);
		await give(A, ids.get(GIFTAPULT));
		const row = sim.emit(
			"store.consume",
			A,
			{ itemRef: String(GIFTAPULT), slot: 1 },
			{ immediate: true }
		);
		const { results } = await sim.flush();
		expect(only(results, sim, row.seq).code).toBe("NO_GIFT_RECIPIENT");
		expect(await owned(A, ids.get(GIFTAPULT))).toBe(1);
	});
});

// Opening a Supply Drop Fragment from the website (#922): POST
// /api/inventory/fragments/open runs the in-game `store.use` fragment roll
// through `runSiteAction`. Abuse cases: someone else's fragment, an item that
// is not a fragment, a visitor. Shared fixtures in test-kit.ts.
//
// Run: bun test src/services/game/store/fragment-site
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import type { FragmentOpenResult } from "@hype/contracts/inventory";
import { InventoryItemModel } from "@hype/db";
import { Hono } from "hono";

import type { App } from "../../../app";
import type { AppEnv } from "../../../lib/http";
import { primaryAction } from "../../inventory/catalog";
import { setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import {
	A,
	B,
	FRAGMENT,
	give,
	join,
	owned,
	profileOf,
	resetStore,
	SHOP_ITEM,
	STORE_MODELS,
	seedCatalog,
} from "./test-kit";

setDefaultTimeout(30_000);

let app: App;
let http: Hono<AppEnv>;

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
	// After the setup: the routes read the test env on import.
	const { onError } = await import("../../../lib/http");
	const { inventoryRoutes } = await import("../../../routes/inventory");
	http = new Hono<AppEnv>();
	http.use(async (c, next) => {
		const id = c.req.header("x-test-user");
		c.set(
			"user",
			id
				? ({ id, name: "Tester", role: "user" } as unknown as NonNullable<
						AppEnv["Variables"]["user"]
					>)
				: null
		);
		await next();
	});
	http.route("/api/inventory", inventoryRoutes);
	http.onError(onError);
}, 120_000);

beforeEach(resetStore);

/** `POST /fragments/open` for inventory row `id` as `user` (none: a visitor). */
function open(id: string | undefined, user: unknown) {
	const headers: Record<string, string> = {
		"content-type": "application/json",
		"idempotency-key": crypto.randomUUID(),
	};
	if (user) {
		headers["x-test-user"] = String(user);
	}
	return http.request("/api/inventory/fragments/open", {
		body: JSON.stringify({ id }),
		headers,
		method: "POST",
	});
}

const errorOf = async (res: Response) =>
	((await res.json()) as { error: { code: string; message: string } }).error;

describe("POST /api/inventory/fragments/open", () => {
	test("opens a fragment: the unit is used up and the roll is granted", async () => {
		const ids = await seedCatalog();
		const sim = await createSimServer(app);
		const userId = await join(sim, A);
		const [frag] = await give(A, ids.get(FRAGMENT));

		const res = await open(frag, userId);
		expect(res.status).toBe(200);
		const body = (await res.json()) as FragmentOpenResult;
		// the supply-drop exclusive roll (1–2) always finds item 3400
		expect(body.items.length).toBeGreaterThanOrEqual(1);
		expect(body.message).toContain("You opened a Supply Drop Fragment");
		expect(await owned(A, ids.get(FRAGMENT))).toBe(0);
		const granted = await InventoryItemModel.countDocuments({
			_id: { $in: body.items.map((i) => i.inventoryId) },
			userId: (await profileOf(A))?.userId,
		});
		expect(granted).toBe(body.items.length);

		// The same row twice: it is gone, nothing more is rolled.
		const again = await open(frag, userId);
		expect(again.status).toBe(404);
		expect(
			await InventoryItemModel.countDocuments({
				userId: (await profileOf(A))?.userId,
			})
		).toBe(body.items.length);
	});

	test("what it held has the fragment's hold (#483)", async () => {
		const ids = await seedCatalog();
		const sim = await createSimServer(app);
		const userId = await join(sim, A);
		const [frag] = await give(A, ids.get(FRAGMENT));
		const heldUntil = new Date(Date.now() + 3_600_000);
		await InventoryItemModel.updateOne({ _id: frag }, { heldUntil });
		expect((await open(frag, userId)).status).toBe(200);
		const rows = await InventoryItemModel.find({ userId }).lean();
		expect(rows.length).toBeGreaterThan(0);
		expect(rows.map((row) => row.heldUntil)).toEqual(rows.map(() => heldUntil));
	});

	test("what it held has the fragment's shop rule (#2038)", async () => {
		const ids = await seedCatalog();
		const sim = await createSimServer(app);
		const userId = await join(sim, A);
		const [frag] = await give(A, ids.get(FRAGMENT));
		await InventoryItemModel.updateOne(
			{ _id: frag },
			{ noResale: true, paidPrice: 0 }
		);
		expect((await open(frag, userId)).status).toBe(200);
		const rows = await InventoryItemModel.find({ userId }).lean();
		expect(rows.length).toBeGreaterThan(0);
		for (const row of rows) {
			expect(row).toMatchObject({ noResale: true, paidPrice: 0 });
		}
	});

	test("someone else's fragment: refused, nothing used or granted", async () => {
		const ids = await seedCatalog();
		const sim = await createSimServer(app);
		await join(sim, A);
		const other = await join(sim, B);
		const [frag] = await give(A, ids.get(FRAGMENT));

		const res = await open(frag, other);
		expect(res.status).toBe(404);
		expect((await errorOf(res)).code).toBe("NOT_FOUND");
		expect(await owned(A, ids.get(FRAGMENT))).toBe(1);
		expect(await InventoryItemModel.countDocuments({ userId: other })).toBe(0);
	});

	test("an item that is not a fragment is refused and kept; a visitor is refused", async () => {
		const ids = await seedCatalog();
		const sim = await createSimServer(app);
		const userId = await join(sim, A);
		const [trail] = await give(A, ids.get(SHOP_ITEM));
		const [frag] = await give(A, ids.get(FRAGMENT));

		const res = await open(trail, userId);
		expect(res.status).toBe(409);
		expect((await errorOf(res)).code).toBe("NOT_A_FRAGMENT");
		expect(await owned(A, ids.get(SHOP_ITEM))).toBe(1);

		expect((await open(frag, null)).status).toBe(401);
		expect(await owned(A, ids.get(FRAGMENT))).toBe(1);
	});
});

test("the inspect window offers to open supply fragments", () => {
	for (const fn of [
		"Chest_SupplyDrop_Fragment",
		"Chest_SupplyChest_Fragment",
	]) {
		expect(primaryAction({ function: fn, type: "Miscellaneous" })).toBe(
			"open-fragment"
		);
	}
	expect(primaryAction({ function: "Chest", type: "Chest" })).toBe("open");
	expect(
		primaryAction({ function: "Item_CheatCode_helium", type: "Miscellaneous" })
	).toBe("in-game");
});

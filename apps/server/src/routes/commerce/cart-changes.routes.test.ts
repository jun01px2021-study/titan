// Many cart lines in one request (#2123).
import { describe, expect, test } from "bun:test";

import type { CartChangesResult } from "@hype/contracts/commerce";
import { CartItemModel, mongoose, StoreItemModel } from "@hype/db";

import { addToCart } from "../../services/commerce/cart";
import {
	makeItem,
	makeUser,
	setupTestDb,
	testDbUrl,
} from "../../services/commerce/test-helpers";

// The server modules connect to DATABASE_URL on import.
process.env.DATABASE_URL = testDbUrl("cartchanges");
process.env.JOBS_ENABLED = "false";
const { call, json } = await import("./hub-test-app");

setupTestDb("cartchanges");

type Player = Awaited<ReturnType<typeof makeUser>>;

const change = (as: Player, changes: { itemId: string; quantity: number }[]) =>
	call("PUT", "/cart/items", { as, body: { changes } });

const amounts = ({ cart }: CartChangesResult) =>
	Object.fromEntries(cart.lines.map((line) => [line.item.id, line.quantity]));

describe("PUT /cart/items", () => {
	test("40 lines go out with one request, the rest stays", async () => {
		const player = await makeUser();
		const other = await makeUser();
		const items = await Promise.all(
			Array.from({ length: 41 }, () => makeItem({ price: 100 }))
		);
		for (const item of items) {
			// biome-ignore lint/performance/noAwaitInLoops: one cart, one after another
			await addToCart(player, item);
		}
		const [kept, ...out] = items;
		await addToCart(other, String(out[0]));
		// One left the shop meanwhile: it can still be taken out.
		await StoreItemModel.deleteOne({
			_id: new mongoose.Types.ObjectId(out[1]),
		});
		const changes = out.map((itemId) => ({ itemId, quantity: 0 }));
		const res = await change(player, changes);
		expect(res.status).toBe(200);
		const answer = await json<CartChangesResult>(res);
		expect(answer.refused).toEqual([]);
		expect(amounts(answer)).toEqual({ [String(kept)]: 1 });
		expect(await CartItemModel.countDocuments({ userId: player })).toBe(1);
		expect(await CartItemModel.countDocuments({ userId: other })).toBe(1);
		// Taken out twice (a second tab) is fine too.
		const again = await json<CartChangesResult>(await change(player, changes));
		expect(again.refused).toEqual([]);
	});

	test("a refused line does not hold up the others", async () => {
		const player = await makeUser();
		const [a, b, absent] = await Promise.all([
			makeItem(),
			makeItem(),
			makeItem(),
		]);
		await addToCart(player, a, 90);
		await addToCart(player, b, 5);
		// The cart holds 100: "b" fits only once "a" has made room.
		const answer = await json<CartChangesResult>(
			await change(player, [
				{ itemId: b, quantity: 80 },
				{ itemId: absent, quantity: 3 },
				{ itemId: a, quantity: 10 },
			])
		);
		expect(amounts(answer)).toEqual({ [a]: 10, [b]: 80 });
		expect(answer.refused).toMatchObject([
			{ code: "NOT_IN_CART", itemId: absent },
		]);
	});

	test("lines that stay count for the limit, lines taken out do not", async () => {
		const player = await makeUser();
		const other = await makeUser();
		const item = await makeItem();
		await addToCart(player, item);
		await addToCart(other, item);
		const lines = (quantity: number) =>
			Array.from({ length: 100 }, () => ({ itemId: item, quantity }));
		expect((await change(player, lines(2))).status).toBe(200);
		expect((await change(player, lines(3))).status).toBe(200);
		const refused = await change(player, [{ itemId: item, quantity: 4 }]);
		expect(refused.status).toBe(429);
		expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
		// Nothing was saved, and somebody else is not held up.
		expect(await CartItemModel.countDocuments({ userId: player })).toBe(3);
		expect((await change(other, lines(2))).status).toBe(200);
		expect((await change(player, lines(0))).status).toBe(200);
		expect(await CartItemModel.countDocuments({ userId: player })).toBe(0);
	});

	test("nobody signed in, no change and a wrong id are refused", async () => {
		const player = await makeUser();
		const itemId = await makeItem();
		const body = { changes: [{ itemId, quantity: 0 }] };
		expect((await call("PUT", "/cart/items", { body })).status).toBe(401);
		expect((await change(player, [])).status).toBe(400);
		expect((await change(player, [{ itemId: "12", quantity: 0 }])).status).toBe(
			400
		);
		expect((await change(player, [{ itemId, quantity: 101 }])).status).toBe(
			400
		);
	});
});

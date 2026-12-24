// Shop voucher routes (#202): who may do what, and the limits of a voucher.
import { describe, expect, test } from "bun:test";

import type { AdminVoucher } from "@hype/contracts/vouchers-admin";

import { addToCart } from "../../services/commerce/cart";
import {
	makeItem,
	makeUser,
	setupTestDb,
	testDbUrl,
} from "../../services/commerce/test-helpers";

// The server modules connect to DATABASE_URL on import.
process.env.DATABASE_URL = testDbUrl("voucherroutes");
process.env.JOBS_ENABLED = "false";
const { call, errorCode, json } = await import("./hub-test-app");

setupTestDb("voucherroutes");

const ADMIN = "/admin/vouchers";
const BODY = {
	code: "ROUTE-10",
	kind: "percent",
	name: "Route",
	validSeconds: 3600,
	value: 10,
};

describe("voucher routes", () => {
	test("root makes one, admin lists and ends it, a player does neither", async () => {
		const staff = await makeUser();
		expect((await call("GET", ADMIN)).status).toBe(401);
		expect((await call("GET", ADMIN, { as: staff })).status).toBe(403);
		expect(
			(await call("POST", ADMIN, { as: staff, body: BODY, role: "admin" }))
				.status
		).toBe(403);
		const made = await call("POST", ADMIN, {
			as: staff,
			body: BODY,
			role: "root",
		});
		expect(made.status).toBe(200);
		const { id } = await json<AdminVoucher>(made);
		const listed = await call("GET", ADMIN, { as: staff, role: "admin" });
		expect(
			(await json<{ items: AdminVoucher[] }>(listed)).items.map((v) => v.id)
		).toContain(id);
		const end = (role: "admin" | "user") =>
			call("PUT", `${ADMIN}/${id}/end`, {
				as: staff,
				body: { reason: "Not needed any more" },
				role,
			});
		expect((await end("user")).status).toBe(403);
		expect((await json<AdminVoucher>(await end("admin"))).state).toBe("ended");
	});

	test("a voucher outside the limits is refused", async () => {
		const staff = await makeUser();
		const item = await makeItem();
		for (const wrong of [
			{ value: 0 },
			{ value: 101 },
			{ kind: "fixed", value: 100_001 },
			{ validSeconds: 0 },
			{ code: "no spaces" },
			{ code: undefined },
			{ itemId: item },
			{ code: undefined, itemId: item, uses: 5 },
			{ name: " " },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: nine small requests
			const res = await call("POST", ADMIN, {
				as: staff,
				body: { ...BODY, ...wrong },
				role: "root",
			});
			expect(res.status).toBe(400);
		}
	});

	test("a player puts a voucher in their own cart and takes it out", async () => {
		const staff = await makeUser();
		const player = await makeUser({ credits: 1000 });
		await addToCart(player, await makeItem({ price: 1000 }));
		await call("POST", ADMIN, {
			as: staff,
			body: { ...BODY, code: "ROUTE-20", value: 20 },
			role: "root",
		});
		const put = (body: unknown) =>
			call("PUT", "/cart/voucher", { as: player, body });
		expect((await call("PUT", "/cart/voucher")).status).toBe(401);
		expect((await put({})).status).toBe(400);
		expect(await errorCode(await put({ code: "nope" }))).toBe(
			"VOUCHER_NOT_FOUND"
		);
		expect(await json(await put({ code: "route-20" }))).toMatchObject({
			total: 800,
			voucher: { discount: 200 },
		});
		expect(await json(await put({ remove: true }))).toMatchObject({
			total: 1000,
		});
		const mine = await call("GET", "/vouchers", { as: player });
		expect(await json(mine)).toEqual({ items: [] });
	});
});

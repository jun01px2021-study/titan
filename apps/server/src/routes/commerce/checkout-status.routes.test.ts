// GET /api/commerce/checkouts/:checkoutId: the buyer's own checkouts only.
import { beforeAll, describe, expect, test } from "bun:test";

import { CheckoutIntentModel, mongoose } from "@hype/db";
import { Hono } from "hono";

import type { AppEnv } from "../../lib/http";
import { setupTestDb, testDbUrl } from "../../services/commerce/test-helpers";

// The server modules connect to DATABASE_URL on import.
process.env.DATABASE_URL = testDbUrl("routes");
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../../lib/http");
const { commerceRoutes } = await import("../commerce");

setupTestDb("routes");

const app = new Hono<AppEnv>();
app.use(async (c, next) => {
	const id = c.req.header("x-test-user");
	c.set(
		"user",
		id
			? ({ id, role: "user" } as unknown as NonNullable<
					AppEnv["Variables"]["user"]
				>)
			: null
	);
	await next();
});
app.route("/api/commerce", commerceRoutes);
app.onError(onError);

const buyer = new mongoose.Types.ObjectId();
const stranger = new mongoose.Types.ObjectId();

const read = (checkoutId: string, user?: mongoose.Types.ObjectId) =>
	app.request(`/api/commerce/checkouts/${checkoutId}`, {
		headers: user ? { "x-test-user": String(user) } : {},
	});

beforeAll(async () => {
	await CheckoutIntentModel.create({
		polarCheckoutId: "co_route",
		slug: "giftcard",
		userId: buyer,
	});
});

describe("GET /checkouts/:checkoutId", () => {
	test("the buyer reads the state", async () => {
		const res = await read("co_route", buyer);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ slug: "giftcard", state: "waiting" });
	});

	test("signed out 401, anyone else 404, a malformed id 400", async () => {
		expect((await read("co_route")).status).toBe(401);
		const res = await read("co_route", stranger);
		expect(res.status).toBe(404);
		expect(await res.json()).toMatchObject({
			error: { code: "CHECKOUT_NOT_FOUND" },
		});
		expect((await read("co%20route", buyer)).status).toBe(400);
	});
});

// HTTP tests for /api/inventory/chests: the paged list, opening by count after
// a skip, one kind at a time, and running past the last chest.
import { afterAll, describe, expect, test } from "bun:test";
import { createHmac, randomUUID } from "node:crypto";
import { clearTestDatabase, SERVER_TEST_DB_URL } from "../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { InventoryItemModel, mongoose, ProfileModel, StoreItemModel } =
	await import("@hype/db");
const { createApp } = await import("../app");
const { auth } = await import("../services");
const { ENV } = await import("../env.server");
const { grantItems } = await import("../services/inventory/testing");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

interface TestUser {
	cookie: string;
	id: string;
	steamId: string;
}

let n = 0;
async function makeUser(role: string): Promise<TestUser> {
	n += 1;
	const steamId = `765611980002${String(10_000 + n)}`;
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `${role}-${n}`,
			role,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({ name: `${role}-${n}`, steamId, userId: user.id });
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
		id: user.id,
		steamId,
	};
}

const call = (
	method: string,
	path: string,
	user: TestUser,
	{ body, key }: { body?: unknown; key?: string | null } = {}
) => {
	const headers: Record<string, string> = {
		cookie: user.cookie,
		origin: ORIGIN,
	};
	if (key) {
		headers["idempotency-key"] = key;
	}
	if (body !== undefined) {
		headers["content-type"] = "application/json";
	}
	return app.request(`/api/inventory${path}`, {
		body: body === undefined ? undefined : JSON.stringify(body),
		headers,
		method,
	});
};

const owner = (u: TestUser) => ({
	steamId: u.steamId,
	userId: new mongoose.Types.ObjectId(u.id),
});

let seq = 0;
async function makeItem(fields: Record<string, unknown>) {
	seq += 1;
	const [doc] = await StoreItemModel.create([
		{
			name: `Item ${seq}`,
			quality: "Common",
			type: "Miscellaneous",
			...fields,
		},
	]);
	if (!doc) {
		throw new Error("create failed");
	}
	return doc;
}

/**
 * A chest of `quality` and something it can drop (its own rarity and the
 * next, for the 3% upgrade). Price 0 keeps the chest itself out of drops.
 */
async function makeChest(quality: string, name?: string) {
	await makeItem({ price: 500, quality });
	await makeItem({ price: 500, quality: "Epic" });
	return makeItem({
		function: "Chest",
		price: 0,
		quality,
		...(name && { name }),
	});
}

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("chests over HTTP", () => {
	interface Page {
		items: { id: string; name: string }[];
		pages: number;
		total: number;
	}
	const list = async (user: TestUser, query = "") =>
		(await (await call("GET", `/chests${query}`, user)).json()) as Page;

	test("pages the list in name order and opens by count after a skip", async () => {
		const player = await makeUser("user");
		const beta = await makeChest("Rare", "Beta Chest");
		const alpha = await makeChest("Rare", "Alpha Chest");
		const betas = await grantItems(owner(player), beta._id, 2);
		const alphas = await grantItems(owner(player), alpha._id, 3);

		const all = await list(player);
		expect(all.total).toBe(5);
		expect(all.pages).toBe(1);
		expect(all.items.map((i) => i.id)).toEqual(
			[...alphas, ...betas].map(String)
		);
		const first = await list(player, "?limit=2&page=1");
		expect(first).toMatchObject({ pages: 3, total: 5 });
		expect(first.items.map((i) => i.id)).toEqual(
			alphas.slice(0, 2).map(String)
		);
		const last = await list(player, "?limit=2&page=3");
		expect(last.items.map((i) => i.id)).toEqual([String(betas[1])]);
		expect((await call("GET", "/chests?limit=0", player)).status).toBe(400);

		// The first chest failed earlier in this run, so the next two are asked.
		const opened = await call("POST", "/chests/open", player, {
			body: { count: 2, skip: 1 },
			key: randomUUID(),
		});
		expect(opened.status).toBe(200);
		const body = (await opened.json()) as { results: { chestId: string }[] };
		expect(body.results.map((r) => r.chestId)).toEqual(
			alphas.slice(1, 3).map(String)
		);
		// What the two dropped is listed too when it is a chest, so only these.
		const left = (await list(player)).items.filter((i) =>
			[alpha.name, beta.name].includes(i.name)
		);
		expect(left.map((i) => i.id)).toEqual([alphas[0], ...betas].map(String));
	});

	test("open N of one kind leaves the other kinds alone (#1077)", async () => {
		const player = await makeUser("user");
		const alpha = await makeChest("Rare");
		const beta = await makeChest("Rare");
		const alphas = await grantItems(owner(player), alpha._id, 2);
		const betas = await grantItems(owner(player), beta._id, 3);
		const res = await call("POST", "/chests/open", player, {
			body: { count: 2, itemId: String(beta._id) },
			key: randomUUID(),
		});
		expect(res.status).toBe(200);
		const body = (await res.json()) as { results: { chestId: string }[] };
		expect(body.results.map((r) => r.chestId)).toEqual(
			betas.slice(0, 2).map(String)
		);
		expect(
			await InventoryItemModel.countDocuments({ _id: { $in: alphas } })
		).toBe(2);
		const wrong = await call("POST", "/chests/open", player, {
			body: { count: 1, itemId: "nonsense" },
			key: randomUUID(),
		});
		expect(wrong.status).toBe(400);
	});

	test("count past the last chest opens what is there, none is an error", async () => {
		const player = await makeUser("user");
		const chest = await makeChest("Rare");
		await grantItems(owner(player), chest._id, 1);
		const res = await call("POST", "/chests/open", player, {
			body: { count: 5 },
			key: randomUUID(),
		});
		expect(res.status).toBe(200);
		expect(((await res.json()) as { results: unknown[] }).results).toHaveLength(
			1
		);
		// The drop may itself be a chest (one from another case): clear it out.
		await InventoryItemModel.deleteMany({ userId: player.id });
		const none = await call("POST", "/chests/open", player, {
			body: { count: 1 },
			key: randomUUID(),
		});
		expect(none.status).toBe(400);
		const err = (await none.json()) as { error: { code: string } };
		expect(err.error.code).toBe("NO_CHESTS");
	});

	test("one refused chest does not stop the others of its group (#1467)", async () => {
		const player = await makeUser("user");
		const chest = await makeChest("Rare");
		const other = await makeItem({ price: 0 });
		const chests = await grantItems(owner(player), chest._id, 12);
		const [notAChest] = await grantItems(owner(player), other._id, 1);
		const ids = [...chests.slice(0, 3), notAChest, ...chests.slice(3)].map(
			String
		);
		const res = await call("POST", "/chests/open", player, {
			body: { ids },
			key: randomUUID(),
		});
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			errors: { code: string; id: string }[];
			results: { chestId: string; inventoryId: string }[];
		};
		expect(body.results.map((r) => r.chestId)).toEqual(chests.map(String));
		expect(body.errors).toMatchObject([
			{ code: "NOT_A_CHEST", id: String(notAChest) },
		]);
		// Every chest is used once and gave its own copy.
		expect(
			await InventoryItemModel.countDocuments({ _id: { $in: chests } })
		).toBe(0);
		expect(
			await InventoryItemModel.countDocuments({
				_id: { $in: body.results.map((r) => r.inventoryId) },
				userId: player.id,
			})
		).toBe(12);
	});
});

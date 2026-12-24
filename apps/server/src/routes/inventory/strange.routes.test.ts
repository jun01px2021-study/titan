// HTTP checks of Strange items (#1358): making one, moving its kills, and every
// refusal leaving the tool and both copies as they were.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/routes/inventory/strange.routes.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { createHmac, randomUUID } from "node:crypto";

import {
	STRANGE_TOOLS,
	type StrangeToolKind,
} from "@hype/contracts/strange-tools";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { InventoryItemModel, mongoose, ProfileModel, StoreItemModel } =
	await import("@hype/db");
const { createApp } = await import("../../app");
const { ENV } = await import("../../env.server");
const { auth } = await import("../../services");
const { inventoryDetail } = await import("../../services/game/items/reads");
const { grantItems } = await import("../../services/inventory/items");
const { ensureStrangeItems } = await import(
	"../../services/inventory/strange-items"
);

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

interface User {
	cookie: string;
	steamId: string;
	userId: string;
}

let n = 76_561_198_358_200_000n;

/** A signed-in player with a profile. */
async function makeUser(): Promise<User> {
	n += 1n;
	const steamId = String(n);
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `strange-${steamId.slice(-5)}`,
			role: "user",
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `Strange ${steamId.slice(-5)}`,
		steamId,
		userId: user.id,
	});
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
		steamId,
		userId: user.id,
	};
}

const makeItem = (item: { function: string; name: string; type: string }) =>
	StoreItemModel.create({ ...item, price: 0, quality: "Common" });

const makeTrail = () =>
	makeItem({ function: "trail", name: "Rainbow Trail", type: "Trail" });

type Item = Awaited<ReturnType<typeof makeItem>>;

/** One copy of the item in the player's inventory; its row id. */
async function give(user: User, item: Item): Promise<string> {
	const [id] = await grantItems(user, item._id, 1, undefined, {
		cause: { origin: "chest" },
	});
	return String(id);
}

const giveTool = async (user: User, kind: StrangeToolKind) =>
	await give(
		user,
		await makeItem({ ...STRANGE_TOOLS[kind], name: STRANGE_TOOLS[kind].type })
	);

async function call(
	user: User | null,
	path: string,
	body: object,
	key?: string
) {
	const res = await app.request(`/api/inventory/items/${path}`, {
		body: JSON.stringify(body),
		headers: {
			"content-type": "application/json",
			"idempotency-key": key ?? randomUUID(),
			origin: ORIGIN,
			...(user ? { cookie: user.cookie } : {}),
		},
		method: "POST",
	});
	const text = await res.text();
	return { json: text ? JSON.parse(text) : null, status: res.status };
}

/** A copy that is Strange already, with this many kills. */
async function giveStrange(user: User, item: Item, kills: number) {
	const id = await give(user, item);
	await InventoryItemModel.updateOne(
		{ _id: id },
		{ $set: { strange: { at: new Date(), kills } } }
	);
	return id;
}

const killsOf = async (id: string) =>
	(await InventoryItemModel.findById(id).lean())?.strange?.kills ?? null;

const owned = async (id: string) =>
	(await InventoryItemModel.exists({ _id: id })) !== null;

beforeAll(async () => {
	await mongoose.connection.asPromise();
}, 60_000);
beforeEach(async () => {
	await clearTestDatabase();
});
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("a Strangifier", () => {
	test("makes a copy Strange, once, and is spent", async () => {
		const ann = await makeUser();
		const trail = await give(ann, await makeTrail());
		const first = await giveTool(ann, "strangifier");
		const second = await giveTool(ann, "strangifier");
		const made = await call(ann, `${trail}/strange`, { toolId: first });
		expect(made.status).toBe(200);
		expect(made.json.item).toMatchObject({ id: trail, strange: { kills: 0 } });
		expect(await owned(first)).toBe(false);

		// A second one may not set the count back to 0.
		await InventoryItemModel.updateOne(
			{ _id: trail },
			{ $set: { "strange.kills": 1234 } }
		);
		const again = await call(ann, `${trail}/strange`, { toolId: second });
		expect(again.status).toBe(409);
		expect(again.json.error.code).toBe("ALREADY_STRANGE");
		expect(await killsOf(trail)).toBe(1234);
		expect(await owned(second)).toBe(true);

		const shown = await inventoryDetail(
			new mongoose.Types.ObjectId(ann.userId),
			0,
			trail
		);
		expect(shown?.name).toBe("Face-Melting Rainbow Trail");
		expect(shown?.description).toContain("Face-Melting, Kills: 1,234");
	});

	test("is refused on a consumable, on others' items and signed out", async () => {
		const ann = await makeUser();
		const bob = await makeUser();
		const tool = await giveTool(ann, "strangifier");
		const potion = await give(
			ann,
			await makeItem({ function: "x", name: "Potion", type: "Consumable" })
		);
		const bobs = await give(bob, await makeTrail());
		const refused = await call(ann, `${potion}/strange`, { toolId: tool });
		expect(refused.status).toBe(409);
		expect(refused.json.error.code).toBe("NOT_STRANGEABLE");
		expect((await call(ann, `${bobs}/strange`, { toolId: tool })).status).toBe(
			404
		);
		expect((await call(null, `${bobs}/strange`, { toolId: tool })).status).toBe(
			401
		);
		expect(await owned(tool)).toBe(true);
	});
});

describe("a Strange Count Transfer Tool", () => {
	test("moves all kills, also when the request is sent twice", async () => {
		const ann = await makeUser();
		const trail = await makeTrail();
		const from = await giveStrange(ann, trail, 1000);
		const to = await giveStrange(ann, trail, 50);
		const toolId = await giveTool(ann, "transfer");
		const key = randomUUID();
		const body = { fromId: from, toolId };
		const first = await call(ann, `${to}/strange-count`, body, key);
		const second = await call(ann, `${to}/strange-count`, body, key);
		expect([first.status, second.status]).toEqual([200, 200]);
		expect(first.json.item.strange).toEqual({ kills: 1050 });
		expect(await killsOf(from)).toBe(0);
		expect(await killsOf(to)).toBe(1050);
		expect(await owned(toolId)).toBe(false);
	});

	test("two tools at once move the kills once", async () => {
		const ann = await makeUser();
		const trail = await makeTrail();
		const from = await giveStrange(ann, trail, 100);
		const to = await giveStrange(ann, trail, 0);
		const tools = [
			await giveTool(ann, "transfer"),
			await giveTool(ann, "transfer"),
		];
		const done = await Promise.all(
			tools.map((toolId) =>
				call(ann, `${to}/strange-count`, { fromId: from, toolId })
			)
		);
		expect(done.map((one) => one.status).sort()).toEqual([200, 409]);
		expect(await killsOf(from)).toBe(0);
		expect(await killsOf(to)).toBe(100);
		expect((await Promise.all(tools.map(owned))).filter(Boolean)).toHaveLength(
			1
		);
	});

	test("a refusal changes and spends nothing", async () => {
		const ann = await makeUser();
		const [trail, other] = [await makeTrail(), await makeTrail()];
		const from = await giveStrange(ann, trail, 100);
		const empty = await giveStrange(ann, trail, 0);
		const plain = await give(ann, trail);
		const elsewhere = await giveStrange(ann, other, 0);
		const tool = await giveTool(ann, "transfer");
		const strangifier = await giveTool(ann, "strangifier");
		const refusals: [string, string, string, string][] = [
			[from, from, tool, "NOT_THE_SAME_ITEM"],
			[elsewhere, from, tool, "NOT_THE_SAME_ITEM"],
			[plain, from, tool, "NOT_STRANGE"],
			[from, empty, tool, "NO_KILLS_TO_MOVE"],
			[empty, from, strangifier, "NOT_A_STRANGE_TOOL"],
		];
		for (const [to, fromId, toolId, code] of refusals) {
			// biome-ignore lint/performance/noAwaitInLoops: one tool, one request after the other
			const refused = await call(ann, `${to}/strange-count`, {
				fromId,
				toolId,
			});
			expect(refused.json.error.code).toBe(code);
		}
		expect(await killsOf(from)).toBe(100);
		expect(await owned(tool)).toBe(true);
		expect(await owned(strangifier)).toBe(true);
	});
});

test("the shop items are added once, clear of the old Strangifiers", async () => {
	expect(await ensureStrangeItems()).toBe(2);
	expect(await ensureStrangeItems()).toBe(0);
	expect(
		await StoreItemModel.findOne({ name: "Item Strangifier" }).lean()
	).toMatchObject({ legacyId: 4036, type: "Strangifier" });
});

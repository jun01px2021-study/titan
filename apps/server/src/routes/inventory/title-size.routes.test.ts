// HTTP checks of the Title Resizer (#1676): resizing an owned title, resizing
// it again, setting it back to normal, next to a Paint Can's colour (#1357),
// and every refusal leaving the tool and the title as they were.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/routes/inventory/title-size.routes.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { createHmac, randomUUID } from "node:crypto";

import { PAINT_CAN_TYPE } from "@hype/contracts/item-paint";
import { TITLE_SLOT_ID } from "@hype/contracts/player-titles";
import {
	TITLE_RESIZER_FUNCTION,
	TITLE_RESIZER_TYPE,
	TITLE_SIZE_MAX,
	TITLE_SIZE_MIN,
} from "@hype/contracts/title-size";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const {
	InventoryItemModel,
	ItemHistoryModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} = await import("@hype/db");
const { createApp } = await import("../../app");
const { ENV } = await import("../../env.server");
const { auth } = await import("../../services");
const { grantItems } = await import("../../services/inventory/items");
const { equipItem } = await import("../../services/inventory/loadout");
const { ensureTitleResizerItem, TITLE_RESIZER_ID } = await import(
	"../../services/inventory/title-resizer-item"
);
const { equippedTitleOf } = await import("../../services/titles/equipped");
const { gameTitleOf } = await import("../../services/titles/game-tag");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

interface User {
	cookie: string;
	steamId: string;
	userId: string;
}

let n = 76_561_198_320_000_000n;

/** A signed-in player with a profile. */
async function makeUser(): Promise<User> {
	n += 1n;
	const steamId = String(n);
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `resizer-${steamId.slice(-5)}`,
			role: "user",
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `Resizer ${steamId.slice(-5)}`,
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

/** One copy of a new store item in the player's inventory; its row id. */
async function give(
	user: User,
	item: { function: string; name: string; type: string }
): Promise<string> {
	const def = await StoreItemModel.create({
		...item,
		price: 0,
		quality: "Common",
	});
	const [id] = await grantItems(user, def._id, 1, undefined, {
		cause: { origin: "chest" },
	});
	return String(id);
}

const giveTitle = (user: User) =>
	give(user, {
		function: "4FE3D0",
		name: "The Unbreakable",
		type: "Player Title",
	});

const giveResizer = (user: User) =>
	give(user, {
		function: TITLE_RESIZER_FUNCTION,
		name: "Title Resizer",
		type: TITLE_RESIZER_TYPE,
	});

async function call(
	method: "DELETE" | "POST",
	user: User | null,
	path: string,
	{ body, key }: { body?: object; key?: string } = {}
) {
	const res = await app.request(`/api/inventory/items/${path}`, {
		body: body ? JSON.stringify(body) : undefined,
		headers: {
			"idempotency-key": key ?? randomUUID(),
			origin: ORIGIN,
			...(body ? { "content-type": "application/json" } : {}),
			...(user ? { cookie: user.cookie } : {}),
		},
		method,
	});
	const text = await res.text();
	return { json: text ? JSON.parse(text) : null, status: res.status };
}

const resize = (
	user: User | null,
	itemId: string,
	toolId: string,
	percent: number,
	key?: string
) =>
	call("POST", user, `${itemId}/title-size`, {
		body: { percent, toolId },
		key,
	});

const reset = (user: User, itemId: string) =>
	call("DELETE", user, `${itemId}/title-size`);

const sizeOf = async (id: string) =>
	(await InventoryItemModel.findById(id).lean())?.titleSize?.percent ?? null;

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

describe("resizing a title", () => {
	test("a worn title takes the size, a new size replaces it, and the reset gives the normal one back", async () => {
		const ann = await makeUser();
		const title = await giveTitle(ann);
		const first = await giveResizer(ann);
		const second = await giveResizer(ann);
		const serial =
			(await InventoryItemModel.findById(first).lean())?.serial ?? 0;
		await equipItem(ann, title, 0, TITLE_SLOT_ID);
		// The game gets no size at all for a title nobody resized.
		expect(await gameTitleOf(ann.userId)).not.toHaveProperty("size");

		const big = await resize(ann, title, first, 125);
		expect(big.status).toBe(200);
		expect(big.json.message).toBe("Title resized to 125%.");
		expect(big.json.item).toMatchObject({
			id: title,
			titleSize: { percent: 125 },
		});
		expect((await equippedTitleOf(ann.userId))?.size).toBe(125);
		expect((await gameTitleOf(ann.userId)).size).toBe(125);

		// The tool is spent, and its history says on what.
		expect(await owned(first)).toBe(false);
		expect(
			await ItemHistoryModel.findOne({ event: "used", serial }).lean()
		).toMatchObject({ refId: title, via: "applied" });

		expect((await resize(ann, title, second, 80)).status).toBe(200);
		expect((await gameTitleOf(ann.userId)).size).toBe(80);

		const normal = await reset(ann, title);
		expect(normal.status).toBe(200);
		expect(normal.json.item).toMatchObject({ id: title, titleSize: null });
		expect(await sizeOf(title)).toBeNull();
		expect(await gameTitleOf(ann.userId)).not.toHaveProperty("size");
		// The reset does not give the tool back.
		expect(await owned(second)).toBe(false);

		const again = await reset(ann, title);
		expect(again.status).toBe(409);
		expect(again.json.error.code).toBe("NOT_RESIZED");
	});

	test("the size and a paint live side by side on one title", async () => {
		const ann = await makeUser();
		const title = await giveTitle(ann);
		const can = await give(ann, {
			function: "pink-as-hell",
			name: "Paint Can: Pink as Hell",
			type: PAINT_CAN_TYPE,
		});
		await equipItem(ann, title, 0, TITLE_SLOT_ID);
		expect((await resize(ann, title, await giveResizer(ann), 140)).status).toBe(
			200
		);
		expect(
			(await call("POST", ann, `${title}/paint`, { body: { canId: can } }))
				.status
		).toBe(200);
		expect(await equippedTitleOf(ann.userId)).toMatchObject({
			color: "FF69B4",
			size: 140,
		});
		// Taking one off leaves the other.
		expect((await call("DELETE", ann, `${title}/paint`)).status).toBe(200);
		expect(await equippedTitleOf(ann.userId)).toMatchObject({
			color: "4FE3D0",
			size: 140,
		});
	});

	test("a request sent twice spends one tool", async () => {
		const ann = await makeUser();
		const title = await giveTitle(ann);
		const tool = await giveResizer(ann);
		const key = randomUUID();
		const first = await resize(ann, title, tool, 110, key);
		const second = await resize(ann, title, tool, 110, key);
		expect([first.status, second.status]).toEqual([200, 200]);
		expect(second.json).toEqual(first.json);
	});

	test("a refused size spends and changes nothing", async () => {
		const ann = await makeUser();
		const bob = await makeUser();
		const title = await giveTitle(ann);
		const tool = await giveResizer(ann);
		const tag = await give(ann, {
			function: "e7b53b",
			name: "Name Tag: Sir",
			type: "Name Tag",
		});
		const bobsTool = await giveResizer(bob);

		expect((await resize(null, title, tool, 120)).status).toBe(401);

		// Past a limit, between two steps, and the normal size.
		for (const percent of [
			TITLE_SIZE_MIN - 5,
			TITLE_SIZE_MAX + 5,
			1000,
			-100,
			112,
			110.5,
			100,
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one tool, one request after the other
			const refused = await resize(ann, title, tool, percent);
			expect(refused.status).toBe(400);
			expect(refused.json.error.code).toBe("INVALID_TITLE_SIZE");
		}

		const notATitle = await resize(ann, tag, tool, 120);
		expect(notATitle.status).toBe(409);
		expect(notATitle.json.error.code).toBe("NOT_RESIZABLE");

		const notATool = await resize(ann, title, tag, 120);
		expect(notATool.status).toBe(400);
		expect(notATool.json.error.code).toBe("NOT_A_TITLE_RESIZER");

		// Neither another player's tool nor another player's title.
		expect((await resize(ann, title, bobsTool, 120)).status).toBe(404);
		expect((await resize(bob, title, bobsTool, 120)).status).toBe(404);

		expect(await sizeOf(title)).toBeNull();
		expect(await Promise.all([tool, tag, bobsTool].map(owned))).toEqual([
			true,
			true,
			true,
		]);
	});
});

describe("the shop item", () => {
	test("is added once, with a price and its own picture", async () => {
		expect(await ensureTitleResizerItem()).toBe(1);
		expect(await ensureTitleResizerItem()).toBe(0);
		expect(
			await StoreItemModel.findOne({ legacyId: TITLE_RESIZER_ID }).lean()
		).toMatchObject({
			function: TITLE_RESIZER_FUNCTION,
			image: "art/items/title-resizer.webp",
			price: 4999,
			type: TITLE_RESIZER_TYPE,
		});
	});
});

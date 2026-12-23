// HTTP checks of item styles (#1678): turning a style on and off on the site
// and in game, every refusal, and that the loadout names the worn title's copy.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/routes/inventory/style.routes.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { createHmac } from "node:crypto";

import { NAME_TAG_SLOT } from "@hype/contracts/name-tags";
import { TITLE_SLOT_ID } from "@hype/contracts/player-titles";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { InventoryItemModel, mongoose, ProfileModel, StoreItemModel } =
	await import("@hype/db");
const { createApp } = await import("../../app");
const { ENV } = await import("../../env.server");
const { auth } = await import("../../services");
const { createSimServer } = await import("../../services/game/testing/sim");
const { grantItems } = await import("../../services/inventory/items");
const { equippedTitleOf } = await import("../../services/titles/equipped");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const GRADIENT = "sweep 7 4FE3D0 B48CFF";

interface User {
	cookie: string;
	steamId: string;
	userId: string;
}

let n = 76_561_198_330_000_000n;

/** A signed-in player with a profile. */
async function makeUser(): Promise<User> {
	n += 1n;
	const steamId = String(n);
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `styler-${steamId.slice(-5)}`,
			role: "user",
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `Styler ${steamId.slice(-5)}`,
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
		function: GRADIENT,
		name: "Title: Aurora",
		type: "Player Title",
	});

const giveTag = (user: User) =>
	give(user, { function: "e7b53b", name: "Name Tag: Sir", type: "Name Tag" });

async function call(
	method: "GET" | "PUT",
	user: User | null,
	path: string,
	body?: unknown
) {
	const res = await app.request(`/api/inventory${path}`, {
		body: body ? JSON.stringify(body) : undefined,
		headers: {
			origin: ORIGIN,
			...(body ? { "content-type": "application/json" } : {}),
			...(user ? { cookie: user.cookie } : {}),
		},
		method,
	});
	const text = await res.text();
	return { json: text ? JSON.parse(text) : null, status: res.status };
}

const pick = (user: User | null, id: string, style: string, on: boolean) =>
	call("PUT", user, `/items/${id}/style`, { on, style });

const stylesOf = async (id: string) => [
	...((await InventoryItemModel.findById(id).lean())?.styles ?? []),
];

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

describe("styles on the site", () => {
	test("a worn title stands still and moves again", async () => {
		const ann = await makeUser();
		const title = await giveTitle(ann);
		await call("PUT", ann, `/loadout/0/${TITLE_SLOT_ID}`, {
			inventoryId: title,
		});
		expect((await equippedTitleOf(ann.userId))?.gradient).toBe(GRADIENT);

		const on = await pick(ann, title, "still", true);
		expect(on.status).toBe(200);
		expect(on.json.message).toBe("Aurora now has still colours.");
		expect(on.json.item).toMatchObject({
			id: title,
			styles: { level: null, offered: ["still"], picked: ["still"] },
		});
		expect(await equippedTitleOf(ann.userId)).not.toHaveProperty("gradient");

		const off = await pick(ann, title, "still", false);
		expect(off.status).toBe(200);
		expect(off.json.message).toBe("Aurora has its moving colours again.");
		expect(off.json.item.styles.picked).toEqual([]);
		expect((await equippedTitleOf(ann.userId))?.gradient).toBe(GRADIENT);
	});

	test("a refused style changes nothing", async () => {
		const ann = await makeUser();
		const bob = await makeUser();
		const title = await giveTitle(ann);

		expect((await pick(null, title, "still", true)).status).toBe(401);
		const theirs = await pick(bob, title, "still", true);
		expect(theirs.status).toBe(404);
		expect(theirs.json.error.code).toBe("ITEM_NOT_FOUND");
		const noLevel = await pick(ann, title, "level", true);
		expect(noLevel.status).toBe(409);
		expect(noLevel.json.error.code).toBe("NOT_OFFERED");
		expect((await pick(ann, title, "sparkly", true)).status).toBe(400);
		expect(await stylesOf(title)).toEqual([]);
	});

	test("the loadout names the copy in the Title slot, and in no other slot", async () => {
		const ann = await makeUser();
		const title = await giveTitle(ann);
		const tag = await giveTag(ann);
		const worn = await call("PUT", ann, `/loadout/0/${TITLE_SLOT_ID}`, {
			inventoryId: title,
		});
		expect(worn.json.slot.copyId).toBe(title);
		const front = await call("PUT", ann, `/loadout/0/${NAME_TAG_SLOT.front}`, {
			inventoryId: tag,
		});
		expect(front.json.slot).not.toHaveProperty("copyId");

		const loadout = await call("GET", ann, "/loadout");
		expect(loadout.status).toBe(200);
		const named = (
			loadout.json.presets as { slots: { copyId?: string; slot: number }[] }[]
		)
			.flatMap((preset) => preset.slots)
			.filter((slot) => slot.copyId);
		expect(named).toHaveLength(1);
		expect(named[0]).toMatchObject({ copyId: title, slot: TITLE_SLOT_ID });
	});
});

describe("styles in game", () => {
	test("answers with the line and every style the copy offers", async () => {
		const ann = await makeUser();
		const title = await giveTitle(ann);
		const body = {
			itemId: title,
			on: true,
			steamId: ann.steamId,
			style: "still",
		};
		const sim = await createSimServer(app);

		// Only for a player who is on the server.
		expect((await sim.request("POST", "/style", body)).status).toBe(403);
		expect(await stylesOf(title)).toEqual([]);

		sim.connect(ann.steamId);
		await sim.flush();
		const res = await sim.request("POST", "/style", body);
		expect(res.status).toBe(200);
		const row = { choices: ["Moving colours", "Still colours"], id: "still" };
		expect(await res.json()).toEqual({
			itemId: title,
			message: "Aurora now has still colours.",
			name: "Aurora",
			styles: [{ ...row, on: true }],
		});
		expect(await stylesOf(title)).toEqual(["still"]);

		const detail = await sim.request(
			"GET",
			`/players/${ann.steamId}/inventory/${title}`
		);
		const shown = (await detail.json()) as { styles?: unknown };
		expect(shown.styles).toEqual([{ ...row, on: true }]);

		const refused = await sim.request("POST", "/style", {
			...body,
			style: "quiet",
		});
		expect(refused.status).toBe(409);
		const { error } = (await refused.json()) as { error?: { code?: string } };
		expect(error?.code).toBe("NOT_OFFERED");
	});
});

// HTTP checks of the Naming Tag and the Description Tag (#1358): writing,
// writing again, removing, what the game reads, and every refusal leaving the
// tool and the item as they were.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/routes/inventory/item-tags.routes.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { createHmac, randomUUID } from "node:crypto";

import { ITEM_TAGS, type ItemTagKind } from "@hype/contracts/item-tags";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const {
	InventoryItemModel,
	ItemHistoryModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	ServerLogModel,
	StoreItemModel,
} = await import("@hype/db");
const { createApp } = await import("../../app");
const { ENV } = await import("../../env.server");
const { auth } = await import("../../services");
const { inventoryDetail } = await import("../../services/game/items/reads");
const { DESCRIPTION_TAG_ID, ensureItemTagItems, NAMING_TAG_ID } = await import(
	"../../services/inventory/item-tag-items"
);
const { grantItems } = await import("../../services/inventory/items");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

interface User {
	cookie: string;
	steamId: string;
	userId: string;
}

let n = 76_561_198_358_000_000n;

/** A signed-in player (or staff member) with a profile. */
async function makeUser(role: "mod" | "user" = "user"): Promise<User> {
	n += 1n;
	const steamId = String(n);
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `tagger-${steamId.slice(-5)}`,
			role,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `Tagger ${steamId.slice(-5)}`,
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

const giveTrail = (user: User) =>
	give(user, { function: "trail", name: "Rainbow Trail", type: "Trail" });

const giveTag = (user: User, kind: ItemTagKind) =>
	give(user, {
		function: ITEM_TAGS[kind].function,
		name: ITEM_TAGS[kind].type,
		type: ITEM_TAGS[kind].type,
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

const write = (
	kind: ItemTagKind,
	user: User | null,
	itemId: string,
	toolId: string,
	text: string,
	key?: string
) =>
	call("POST", user, `${itemId}/${ITEM_TAGS[kind].path}`, {
		body: { text, toolId },
		key,
	});

const clear = (kind: ItemTagKind, user: User, itemId: string) =>
	call("DELETE", user, `${itemId}/${ITEM_TAGS[kind].path}`);

/** The staff route: take the text off anybody's item. */
const takeDown = (kind: ItemTagKind, user: User | null, itemId: string) =>
	call("POST", user, `${itemId}/${ITEM_TAGS[kind].path}/takedown`, {
		body: { reason: "Insults a player" },
	});

const copy = (id: string) => InventoryItemModel.findById(id).lean();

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

describe("naming an item", () => {
	test("the name is written, replaced and removed, and each tag is spent", async () => {
		const ann = await makeUser();
		const trail = await giveTrail(ann);
		const first = await giveTag(ann, "name");
		const second = await giveTag(ann, "name");
		const serial = (await copy(first))?.serial ?? 0;

		const named = await write("name", ann, trail, first, "  Old Faithful ");
		expect(named.status).toBe(200);
		expect(named.json.item).toMatchObject({
			customName: "Old Faithful",
			customText: null,
			id: trail,
			name: "Rainbow Trail",
		});
		expect(await owned(first)).toBe(false);
		expect(
			await ItemHistoryModel.findOne({ event: "used", serial }).lean()
		).toMatchObject({ refId: trail, via: "applied" });

		const again = await write("name", ann, trail, second, "New Faithful");
		expect(again.status).toBe(200);
		expect((await copy(trail))?.customName?.text).toBe("New Faithful");

		const removed = await clear("name", ann, trail);
		expect(removed.status).toBe(200);
		expect(removed.json.item.customName).toBeNull();
		expect((await copy(trail))?.customName ?? null).toBeNull();
		expect(await owned(second)).toBe(false);

		const twice = await clear("name", ann, trail);
		expect(twice.status).toBe(409);
		expect(twice.json.error.code).toBe("NOT_TAGGED");
	});

	test("a name and a description live side by side, and the game shows both with the real name", async () => {
		const ann = await makeUser();
		const trail = await giveTrail(ann);
		await write("name", ann, trail, await giveTag(ann, "name"), "Sparky");
		const both = await write(
			"description",
			ann,
			trail,
			await giveTag(ann, "description"),
			"It leaves glitter everywhere."
		);
		expect(both.status).toBe(200);
		expect(both.json.item).toMatchObject({
			customName: "Sparky",
			customText: "It leaves glitter everywhere.",
		});
		const shown = await inventoryDetail(
			new mongoose.Types.ObjectId(ann.userId),
			0,
			trail
		);
		expect(shown?.name).toBe('"Sparky"');
		expect(shown?.description).toContain("Item: Rainbow Trail");
		expect(shown?.description).toContain('"It leaves glitter everywhere."');

		expect((await clear("name", ann, trail)).json.item).toMatchObject({
			customName: null,
			customText: "It leaves glitter everywhere.",
		});
	});

	test("a request sent twice spends one tag", async () => {
		const ann = await makeUser();
		const trail = await giveTrail(ann);
		const tag = await giveTag(ann, "name");
		const key = randomUUID();
		const first = await write("name", ann, trail, tag, "Sparky", key);
		const second = await write("name", ann, trail, tag, "Sparky", key);
		expect([first.status, second.status]).toEqual([200, 200]);
		expect(second.json).toEqual(first.json);
	});

	test("a refused text or item spends and changes nothing", async () => {
		const ann = await makeUser();
		const bob = await makeUser();
		const trail = await giveTrail(ann);
		const tag = await giveTag(ann, "name");
		const lines = await giveTag(ann, "description");
		const bobsTag = await giveTag(bob, "name");

		expect((await write("name", null, trail, tag, "Sparky")).status).toBe(401);

		for (const text of ["", "   ", "a".repeat(41), "Admin", "<b>Sparky</b>"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one tag, one request after the other
			const refused = await write("name", ann, trail, tag, text);
			expect(refused.status).toBe(400);
			expect(refused.json.error.code).toBe("INVALID_ITEM_TAG");
		}

		// The other tag, a tag on a tag, and other players' things.
		const wrongTool = await write("name", ann, trail, lines, "Sparky");
		expect(wrongTool.status).toBe(400);
		expect(wrongTool.json.error.code).toBe("NOT_AN_ITEM_TAG");
		const onTag = await write("name", ann, lines, tag, "Sparky");
		expect(onTag.status).toBe(409);
		expect(onTag.json.error.code).toBe("NOT_TAGGABLE");
		expect((await write("name", ann, trail, bobsTag, "Sparky")).status).toBe(
			404
		);
		expect((await write("name", bob, trail, bobsTag, "Sparky")).status).toBe(
			404
		);

		expect((await copy(trail))?.customName ?? null).toBeNull();
		expect(await Promise.all([tag, lines, bobsTag].map(owned))).toEqual([
			true,
			true,
			true,
		]);
	});
});

describe("staff take a text off", () => {
	test("a moderator removes each text; the log keeps it and the owner is told", async () => {
		const ann = await makeUser();
		const mod = await makeUser("mod");
		const trail = await giveTrail(ann);
		const texts = { description: "Bob is a fool", name: "Bad Bob" };
		for (const kind of ["name", "description"] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one item, one request after the other
			const tag = await giveTag(ann, kind);
			await write(kind, ann, trail, tag, texts[kind]);
			const done = await takeDown(kind, mod, trail);
			expect(done.status).toBe(200);
			expect((await copy(trail))?.[ITEM_TAGS[kind].field] ?? null).toBeNull();
			expect(await owned(tag)).toBe(false);

			const rows = await ServerLogModel.find({ steamId: mod.steamId }).lean();
			const row = rows.find((r) => r.message.includes(texts[kind]));
			expect(row?.message).toContain(trail);
			expect(row?.message).toContain("Insults a player");
			const note = await NotificationModel.findOne({
				recipientId: new mongoose.Types.ObjectId(ann.userId),
				title: `Item ${kind} removed`,
			}).lean();
			expect(note?.message).toContain("Insults a player");
		}
		const twice = await takeDown("name", mod, trail);
		expect(twice.status).toBe(409);
		expect(twice.json.error.code).toBe("NOT_TAGGED");
	});

	test("the owner, other players and guests cannot use it, nor staff on their own or a colleague's item", async () => {
		const ann = await makeUser();
		const bob = await makeUser();
		const mod = await makeUser("mod");
		const colleague = await makeUser("mod");
		const trail = await giveTrail(ann);
		const modsTrail = await giveTrail(mod);
		await write("name", ann, trail, await giveTag(ann, "name"), "Sparky");
		await write("name", mod, modsTrail, await giveTag(mod, "name"), "Sparky");

		expect((await takeDown("name", null, trail)).status).toBe(401);
		expect((await takeDown("name", ann, trail)).status).toBe(403);
		expect((await takeDown("name", bob, trail)).status).toBe(403);
		const own = await takeDown("name", mod, modsTrail);
		expect(own.status).toBe(400);
		expect(own.json.error.code).toBe("CANNOT_MODIFY_SELF");
		expect((await takeDown("name", colleague, modsTrail)).status).toBe(403);

		for (const id of [trail, modsTrail]) {
			// biome-ignore lint/performance/noAwaitInLoops: two reads
			expect((await copy(id))?.customName?.text).toBe("Sparky");
		}
		expect(await ServerLogModel.countDocuments({})).toBe(0);
	});

	test("a wrapped or a missing item is refused and keeps its text", async () => {
		const ann = await makeUser();
		const mod = await makeUser("mod");
		const trail = await giveTrail(ann);
		await write("name", ann, trail, await giveTag(ann, "name"), "Sparky");
		await InventoryItemModel.updateOne(
			{ _id: trail },
			{ $set: { wrap: { at: new Date(), by: ann.userId } } }
		);
		const wrapped = await takeDown("name", mod, trail);
		expect(wrapped.status).toBe(409);
		expect(wrapped.json.error.code).toBe("ITEM_WRAPPED");
		expect((await copy(trail))?.customName?.text).toBe("Sparky");

		const gone = await takeDown(
			"name",
			mod,
			String(new mongoose.Types.ObjectId())
		);
		expect(gone.status).toBe(404);
		expect(gone.json.error.code).toBe("ITEM_NOT_FOUND");
	});
});

describe("the shop items", () => {
	test("are added once, with a price and a picture of their own", async () => {
		expect(await ensureItemTagItems()).toBe(2);
		expect(await ensureItemTagItems()).toBe(0);
		expect(
			await StoreItemModel.findOne({ legacyId: NAMING_TAG_ID }).lean()
		).toMatchObject({
			function: "item-name",
			image: "art/items/naming-tag.svg",
			price: 2999,
			type: "Naming Tag",
		});
		expect(
			await StoreItemModel.findOne({ legacyId: DESCRIPTION_TAG_ID }).lean()
		).toMatchObject({
			function: "item-description",
			image: "art/items/description-tag.svg",
			price: 1999,
			type: "Description Tag",
		});
	});
});

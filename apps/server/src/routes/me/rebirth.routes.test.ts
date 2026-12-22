// /api/me/rebirth through the real app and Better Auth sessions (#675): the
// level gate, one confirm for every rebirth the XP pays for, what stays, and
// that double clicks and retries never rebirth twice.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac, randomUUID } from "node:crypto";

import { REBIRTH_PATH } from "@hype/contracts/rebirth";
import {
	rebirthResultSchema,
	rebirthStatusSchema,
} from "@hype/contracts/rebirth-schema";
import { withTransaction } from "@hype/db/lib/tx";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	GameServerModel,
	InventoryItemModel,
	LedgerEntryModel,
	mongoose,
	ProfileModel,
	RateLimitModel,
	RconCommandModel,
	RebirthModel,
	SeasonBadgeModel,
	SessionModel,
	StoreItemModel,
	UserModel,
	XpEntryModel,
} = await import("@hype/db");
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");
const { grantProfileXp } = await import("../../services/core/grant-xp");
const { xpForLevel } = await import("../../services/core/level");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

interface TestUser {
	cookie: string;
	id: string;
	steamId: string;
}

let chestId: string;
let seq = 0;

async function makePlayer(
	score: number,
	extra: Record<string, unknown> = {}
): Promise<TestUser> {
	seq += 1;
	const steamId = String(76_561_198_330_000_000n + BigInt(seq));
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `rebirth-${seq}`,
			steamId,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		credits: 12_300,
		gems: 45,
		name: `rebirth-${seq}`,
		score,
		steamId,
		userId: new mongoose.Types.ObjectId(user.id),
		...extra,
	});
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
	as?: TestUser,
	body?: unknown,
	path: string = REBIRTH_PATH,
	headers: Record<string, string> = {}
) =>
	app.request(path, {
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
		headers: {
			"content-type": "application/json",
			origin: ORIGIN,
			...(as ? { cookie: as.cookie } : {}),
			...headers,
		},
		method,
	});

const status = async (as: TestUser) => {
	const res = await call("GET", as);
	expect(res.status).toBe(200);
	return rebirthStatusSchema.strict().parse(await res.json());
};
const confirm = async (as: TestUser, from: number) => {
	const res = await call("POST", as, { from });
	expect(res.status).toBe(200);
	return rebirthResultSchema.strict().parse(await res.json());
};
const errorOf = async (res: Response) =>
	((await res.json()) as { error: { code: string; message: string } }).error;
const profileOf = (as: TestUser) =>
	ProfileModel.findOne({ userId: as.id }).lean();
const chestsOf = async (as: TestUser) => {
	const rows = await InventoryItemModel.find({
		itemId: chestId,
		userId: as.id,
	}).lean<{ quantity?: number }[]>();
	return rows.reduce((sum, r) => sum + (r.quantity ?? 1), 0);
};
const chatLines = () => RconCommandModel.find().lean<{ command: string }[]>();

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all([
		UserModel.init(),
		ProfileModel.init(),
		SessionModel.init(),
		RconCommandModel.init(),
		RebirthModel.init(),
		SeasonBadgeModel.init(),
		XpEntryModel.init(),
		InventoryItemModel.init(),
		LedgerEntryModel.init(),
	]);
	const chest = await StoreItemModel.create({
		legacyId: 2518,
		name: "Legendary Chest",
		quality: "legendary",
		type: "chest",
	});
	chestId = String(chest._id);
	await GameServerModel.create({
		address: "203.0.113.20:27015",
		alias: "rebirth",
		host: "titan",
		region: "asia",
	});
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("who can rebirth", () => {
	test("needs a session and a body of its own shape", async () => {
		const player = await makePlayer(0);
		expect((await call("GET")).status).toBe(401);
		expect((await call("POST", undefined, { from: 0 })).status).toBe(401);
		expect((await call("POST", player, {})).status).toBe(400);
		expect((await call("POST", player, { from: -1 })).status).toBe(400);
		expect((await call("POST", player, { from: 0, to: 9 })).status).toBe(400);
	});

	test("level 149 cannot: nothing changes", async () => {
		const player = await makePlayer(xpForLevel(150) - 1);
		const before = await status(player);
		expect(before).toMatchObject({
			boost: 1,
			count: 0,
			level: 149,
			next: { boost: 1.5, level: 150, number: 1, xp: 2_525_000 },
			plan: null,
		});
		const res = await call("POST", player, { from: 0 });
		expect(res.status).toBe(409);
		expect(await errorOf(res)).toMatchObject({
			code: "LEVEL_TOO_LOW",
			message: "Rebirth 1 needs level 150. You are level 149.",
		});
		expect(await status(player)).toEqual(before);
		expect(await chestsOf(player)).toBe(0);
		expect((await profileOf(player))?.rebirth).toBeUndefined();
	});
});

describe("a confirm", () => {
	test("level 150: level 1, R1, 1.5x, one chest, one chat line, a history row", async () => {
		await RconCommandModel.deleteMany({});
		const player = await makePlayer(xpForLevel(150) + 700);
		const before = await profileOf(player);
		const { rebirth, status: after } = await confirm(player, 0);
		expect(rebirth).toMatchObject({
			boost: 1.5,
			chests: 1,
			from: 0,
			levelAfter: 1,
			levelBefore: 150,
			spentXp: 2_525_000,
			to: 1,
		});
		expect(after).toMatchObject({
			boost: 1.5,
			count: 1,
			history: [rebirth],
			level: 1,
			lifetimeLevel: 150,
			lifetimeXp: 2_525_700,
			next: { level: 225, number: 2 },
			plan: null,
			xp: 700,
		});
		expect(after.badges.filter((b) => b.earnedAt)).toEqual([
			{ earnedAt: rebirth.at, rebirths: 1 },
		]);
		expect(await chestsOf(player)).toBe(1);

		// Lifetime XP, the wallet and everything else on the profile stay.
		const {
			rebirth: stored,
			updatedAt: _a,
			...rest
		} = (await profileOf(player)) as Record<string, unknown> & {
			rebirth: unknown;
		};
		const { updatedAt: _b, ...was } = before as Record<string, unknown>;
		expect(rest).toEqual(was);
		expect(stored).toMatchObject({ count: 1, spentXp: 2_525_000 });

		const lines = await chatLines();
		expect(lines.map((l) => l.command)).toEqual([
			`sm_ga_chat {titanpink}rebirth-${seq} {titanwhite}has just been reborn as {titangreen2}R1{titanwhite} and now earns {titanblue}1.5x{titanwhite} career XP!`,
		]);
	});

	test("level 1200 becomes R4 at level 245 with four chests", async () => {
		const player = await makePlayer(xpForLevel(1200));
		expect((await status(player)).plan).toEqual({
			boost: 3,
			chests: 4,
			levelAfter: 245,
			spentXp: 19_100_000,
			to: 4,
		});
		const { status: after } = await confirm(player, 0);
		expect(after).toMatchObject({ count: 4, level: 245, lifetimeLevel: 1200 });
		expect(after.badges.filter((b) => b.earnedAt)).toHaveLength(4);
		expect(await chestsOf(player)).toBe(4);
	});

	test("the next one adds up, and needs its own level", async () => {
		const spentXp = xpForLevel(150);
		const player = await makePlayer(spentXp + xpForLevel(225), {
			rebirth: { at: new Date(), count: 1, spentXp },
		});
		const { rebirth } = await confirm(player, 1);
		expect(rebirth).toMatchObject({ boost: 2, from: 1, levelAfter: 1, to: 2 });
		expect((await profileOf(player))?.rebirth).toMatchObject({
			count: 2,
			spentXp: spentXp + xpForLevel(225),
		});
		expect((await call("POST", player, { from: 2 })).status).toBe(409);
	});

	test("every name shows the new level and mark, boards keep lifetime XP", async () => {
		const player = await makePlayer(xpForLevel(1200));
		await confirm(player, 0);
		const me = (await (
			await call("GET", player, undefined, "/api/core/me")
		).json()) as Record<string, unknown>;
		expect(me).toMatchObject({ level: 245, rebirths: 4 });
		const levels = await (
			await call(
				"GET",
				player,
				undefined,
				`/api/social/profiles/${player.steamId}/levels`
			)
		).json();
		expect(levels).toMatchObject({
			career: 245,
			careerLifetime: 1200,
			rebirths: 4,
		});
	});
});

describe("a repeated confirm", () => {
	test("ten clicks at once rebirth once", async () => {
		await RateLimitModel.deleteMany({});
		await RconCommandModel.deleteMany({});
		const player = await makePlayer(xpForLevel(150) * 3);
		const answers = await Promise.all(
			Array.from({ length: 10 }, () => call("POST", player, { from: 0 }))
		);
		const ok = answers.filter((r) => r.status === 200);
		expect(ok.length).toBeGreaterThan(0);
		const bodies = await Promise.all(
			ok.map(async (r) => rebirthResultSchema.parse(await r.json()))
		);
		for (const body of bodies) {
			expect(body.rebirth).toEqual(bodies[0]?.rebirth as never);
		}
		const to = bodies[0]?.rebirth.to ?? 0;
		expect((await profileOf(player))?.rebirth?.count).toBe(to);
		expect(await RebirthModel.countDocuments({ userId: player.id })).toBe(1);
		expect(await chestsOf(player)).toBe(to);
		expect(await chatLines()).toHaveLength(1);
	});

	test("a late retry gets the first answer, a wrong count is refused", async () => {
		const player = await makePlayer(xpForLevel(150));
		const first = await confirm(player, 0);
		const again = await confirm(player, 0);
		expect(again.rebirth).toEqual(first.rebirth);
		expect(again.status).toEqual(first.status);
		const res = await call("POST", player, { from: 3 });
		expect(res.status).toBe(409);
		expect((await errorOf(res)).code).toBe("REBIRTH_CHANGED");
		expect(await chestsOf(player)).toBe(1);
	});

	test("two at the same moment, with keys of their own, rebirth once", async () => {
		await RconCommandModel.deleteMany({});
		const players = await Promise.all(
			Array.from({ length: 6 }, () => makePlayer(xpForLevel(1200)))
		);
		await Promise.all(
			players.map(async (player) => {
				const pair = await Promise.all(
					[randomUUID(), randomUUID()].map((key) =>
						call("POST", player, { from: 0 }, REBIRTH_PATH, {
							"idempotency-key": key,
						})
					)
				);
				expect(pair.map((r) => r.status)).toEqual([200, 200]);
				const [a, b] = await Promise.all(
					pair.map(async (r) => rebirthResultSchema.parse(await r.json()))
				);
				expect(a?.rebirth).toEqual(b?.rebirth as never);
				expect((await profileOf(player))?.rebirth).toMatchObject({
					count: 4,
					spentXp: 19_100_000,
				});
				expect(await RebirthModel.countDocuments({ userId: player.id })).toBe(
					1
				);
				expect(await chestsOf(player)).toBe(4);
			})
		);
		expect(await chatLines()).toHaveLength(players.length);
	});

	test("XP earned at the same moment is never lost", async () => {
		const start = xpForLevel(150);
		const player = await makePlayer(start);
		const userId = new mongoose.Types.ObjectId(player.id);
		const why = { reason: "farm.harvest" } as const;
		const earn = () =>
			withTransaction((tx) => grantProfileXp(userId, 100, why, tx), {
				maxRetries: 30, // nine writers on one profile
			});
		const [res, ...earned] = await Promise.all([
			call("POST", player, { from: 0 }),
			...Array.from({ length: 8 }, earn),
		]);
		expect(res.status).toBe(200);
		// 100 before the rebirth, 150 after it.
		for (const xp of earned) {
			expect([100, 150]).toContain(xp as number);
		}
		const total = earned.reduce<number>((sum, xp) => sum + (xp ?? 0), start);
		const profile = await profileOf(player);
		expect(profile?.score).toBe(total);
		expect(profile?.rebirth).toMatchObject({ count: 1, spentXp: start });
		const rows = await XpEntryModel.find({ userId }).lean();
		expect(rows.reduce((sum, r) => sum + r.delta, start)).toBe(total);
	});

	test("a missing chest item undoes everything", async () => {
		await StoreItemModel.updateOne({ _id: chestId }, { $set: { legacyId: 1 } });
		try {
			const player = await makePlayer(xpForLevel(150));
			expect((await call("POST", player, { from: 0 })).status).toBe(422);
			expect((await profileOf(player))?.rebirth).toBeUndefined();
			expect(await RebirthModel.countDocuments({ userId: player.id })).toBe(0);
		} finally {
			await StoreItemModel.updateOne(
				{ _id: chestId },
				{ $set: { legacyId: 2518 } }
			);
		}
	});
});

/** Every document of every collection that belongs to the player, by id. */
async function everythingOf(player: TestUser) {
	const userId = new mongoose.Types.ObjectId(player.id);
	const own = { $or: [{ userId }, { steamId: player.steamId }] };
	const all = new Map<string, Record<string, unknown>>();
	const collections = (await mongoose.connection.db?.collections()) ?? [];
	await Promise.all(
		collections.map(async (coll) => {
			const docs = await coll.find(own).toArray();
			for (const doc of docs) {
				all.set(`${coll.collectionName}/${doc._id}`, doc);
			}
		})
	);
	return all;
}

/** Makes every insert and update of a collection fail in the database. */
const refuseWrites = (collection: string, refuse: boolean) =>
	mongoose.connection.db?.command({
		collMod: collection,
		validator: refuse ? { refusedByTest: { $exists: true } } : {},
	});

describe("player progress", () => {
	/** A player with an item, a season badge and a wallet. */
	async function richPlayer() {
		const player = await makePlayer(xpForLevel(150) + 5);
		const userId = new mongoose.Types.ObjectId(player.id);
		const hat = await StoreItemModel.create({
			name: "Test Hat",
			quality: "Rare",
			type: "Hat",
		});
		await InventoryItemModel.create([
			{ itemId: hat._id, quantity: 3, userId },
			{ itemId: chestId, quantity: 2, userId },
		]);
		await SeasonBadgeModel.create({
			kind: "top10",
			label: "Season 1 top 10",
			season: 1,
			steamId: player.steamId,
			userId,
		});
		return player;
	}

	test("a confirm only adds: items, badges, wallet and XP stay as they were", async () => {
		const player = await richPlayer();
		const before = await everythingOf(player);
		await confirm(player, 0);
		const after = await everythingOf(player);
		for (const [id, doc] of before) {
			if (id.startsWith("profiles/")) {
				const { rebirth, updatedAt: _a, ...rest } = after.get(id) ?? {};
				const { updatedAt: _b, ...was } = doc;
				expect(rest).toEqual(was);
				expect(rebirth).toMatchObject({ count: 1 });
			} else {
				expect(after.get(id)).toEqual(doc);
			}
		}
		expect(await chestsOf(player)).toBe(3);
	});

	test.each([
		["the history row", "rebirths"],
		["the chest", "store_inventory"],
		["the chat line, the last write", "rcon_commands"],
	])("a failure at %s undoes all of it, and a retry works", async (_, coll) => {
		const player = await richPlayer();
		await RconCommandModel.deleteMany({});
		const key = { "idempotency-key": randomUUID() };
		const before = await everythingOf(player);
		await refuseWrites(coll, true);
		try {
			const res = await call("POST", player, { from: 0 }, REBIRTH_PATH, key);
			expect(res.status).toBe(500);
		} finally {
			await refuseWrites(coll, false);
		}
		expect(await everythingOf(player)).toEqual(before);
		expect(await chatLines()).toHaveLength(0);

		const res = await call("POST", player, { from: 0 }, REBIRTH_PATH, key);
		expect(res.status).toBe(200);
		expect((await profileOf(player))?.rebirth).toMatchObject({ count: 1 });
		expect(await RebirthModel.countDocuments({ userId: player.id })).toBe(1);
		expect(await chestsOf(player)).toBe(3);
		expect(await chatLines()).toHaveLength(1);
	});
});

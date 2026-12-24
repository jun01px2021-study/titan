// Lunar New Year red packets over HTTP (#187), with a fixed clock and the real
// test database: the packet is there from 6 to 20 February 2027 (UTC) and at
// no other moment, takes 5 hours of play, is given once per player and year
// however often and fast they click, pays once when opened (also after the
// festival), and pays only its new owner once given away.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/routes/inventory/red-packet.routes.test.ts
import {
	afterAll,
	afterEach,
	beforeAll,
	describe,
	expect,
	setSystemTime,
	test,
} from "bun:test";
import { randomUUID } from "node:crypto";

import { IDEMPOTENT_REPLAY_HEADER } from "@hype/contracts/idempotency";
import {
	RED_PACKET_PLAY_SECONDS,
	RED_PACKET_PRIZES,
} from "@hype/contracts/lunar-new-year";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const {
	BanModel,
	InventoryItemModel,
	ItemClaimModel,
	LedgerEntryModel,
	mongoose,
	ProfileModel,
	ServerPlaytimeModel,
} = await import("@hype/db");
const { createApp } = await import("../../app");
const { ENV } = await import("../../env.server");
const { forgetBanLockouts } = await import("../../lib/ban-gate");
const { auth } = await import("../../services");
const { invalidateStoreCatalog } = await import(
	"../../services/inventory/catalog-cache"
);
const { claimRedPacket, ensureRedPacketItem } = await import(
	"../../services/inventory/red-packet"
);
const { offerInput } = await import("../../services/market/market.fixtures");
const { getOrCreateSecret } = await import(
	"../../services/market/trade-partner"
);
const { acceptOffer, sendOffer } = await import("../../services/market/trades");
const { mintSessionCookie, sessionUserFactory } = await import(
	"../../testing/session-users"
);

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const env = { auth, secret: ENV.BETTER_AUTH_SECRET };
const makeUser = sessionUserFactory(env, {
	steamIdBase: 76_561_198_187_000_000n,
});
type User = Awaited<ReturnType<typeof makeUser>>;

const BEFORE = new Date("2027-02-05T23:59:59.999Z");
const FIRST_MOMENT = new Date("2027-02-06T00:00:00.000Z");
const FESTIVAL = new Date("2027-02-10T12:00:00Z");
const LAST_MOMENT = new Date("2027-02-20T23:59:59.999Z");
const OVER = new Date("2027-02-21T00:00:00.000Z");
const MONTHS_LATER = new Date("2027-05-01T12:00:00Z");
const NEXT_YEAR = new Date("2028-01-30T12:00:00Z");
const PRIZES = RED_PACKET_PRIZES.map((p) => p.cents);
const PACKET = "/red-packet";
/** Clicks at the same moment. */
const AT_ONCE = 5;

const oid = (user: User) => new mongoose.Types.ObjectId(user.id);
const owner = (user: User) => ({ steamId: user.steamId, userId: oid(user) });
const actor = (user: User) => ({ ...owner(user), name: user.name });

const setPlayed = (user: User, seconds: number) =>
	ServerPlaytimeModel.updateOne(
		{ steamId: user.steamId },
		{ $set: { total: seconds } },
		{ upsert: true }
	);

/** It is now `now`: a signed-in player with `played` seconds on the servers. */
async function playerAt(now: Date, played = RED_PACKET_PLAY_SECONDS) {
	setSystemTime(now);
	const user = await makeUser("user");
	await setPlayed(user, played);
	return user;
}

/** It is now `now`: the same player, signed in again. */
async function backAt(user: User, now: Date): Promise<User> {
	setSystemTime(now);
	return { ...user, cookie: await mintSessionCookie(env, user.id) };
}

interface Answer {
	json: Record<string, unknown> & { error?: { code: string } };
	replayed: boolean;
	status: number;
}

async function call(
	method: "GET" | "POST",
	path: string,
	user: User | null,
	key: string | null = randomUUID()
): Promise<Answer> {
	const headers: Record<string, string> = { origin: ORIGIN };
	if (user) {
		headers.cookie = user.cookie;
	}
	if (method === "POST" && key) {
		headers["idempotency-key"] = key;
	}
	const res = await app.request(`/api/inventory${path}`, { headers, method });
	return {
		json: (await res.json()) as Answer["json"],
		replayed: res.headers.get(IDEMPOTENT_REPLAY_HEADER) === "true",
		status: res.status,
	};
}

const state = async (user: User) => (await call("GET", PACKET, user)).json;
const claim = (user: User, key?: string) => call("POST", PACKET, user, key);
const open = (user: User, packetId: string, key?: string) =>
	call("POST", `/items/${packetId}/use`, user, key);

/** The row ids of the packets a player holds (they hold nothing else). */
async function packetsOf(user: User): Promise<string[]> {
	const rows = await InventoryItemModel.find({ userId: oid(user) }).lean();
	return rows.map((row) => String(row._id));
}

const claimsOf = (user: User) =>
	ItemClaimModel.countDocuments({ userId: oid(user) });

/** What opening packets paid the player: the ledger rows, oldest first. */
const paidTo = (user: User) =>
	LedgerEntryModel.find({
		reason: "inventory.use.redpacket",
		userId: oid(user),
	})
		.sort({ _id: 1 })
		.lean();

const creditsOf = async (user: User) =>
	(await ProfileModel.findOne({ userId: oid(user) }).lean())?.credits ?? -1;

/** Take this year's packet; its row id. */
async function takePacket(user: User): Promise<string> {
	expect((await claim(user)).status).toBe(200);
	const [id, ...more] = await packetsOf(user);
	if (!id || more.length > 0) {
		throw new Error(`expected one packet, got ${more.length + (id ? 1 : 0)}`);
	}
	return id;
}

/** `packetId` was opened by `user` once: one prize, one ledger row, no copy. */
async function expectPaidOnce(user: User, packetId: string) {
	const rows = await paidTo(user);
	expect(rows).toHaveLength(1);
	expect(rows[0]).toMatchObject({
		currency: "credits",
		refId: packetId,
		refType: "InventoryItem",
	});
	expect(PRIZES).toContain(rows[0]?.delta ?? 0);
	expect(await creditsOf(user)).toBe(rows[0]?.delta ?? 0);
	expect(await packetsOf(user)).toEqual([]);
}

/** Send `packetId` to `to` as a gift-only trade offer; the offer's id. */
async function offerGift(from: User, to: User, packetId: string) {
	const secret = await getOrCreateSecret(oid(to));
	const offer = await sendOffer(
		actor(from),
		offerInput(actor(to), secret, { gift: true, myItems: [packetId] })
	);
	return offer.id;
}

beforeAll(async () => {
	await mongoose.connection.asPromise();
	await resetTestDatabase();
	await ensureRedPacketItem();
	// The in-process catalogue is up to a minute old: it must know the packet.
	invalidateStoreCatalog();
}, 60_000);

afterEach(() => {
	setSystemTime();
	forgetBanLockouts();
});

afterAll(async () => {
	setSystemTime();
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("when a red packet is given", () => {
	test("the moment before the festival: nothing to take", async () => {
		const user = await playerAt(BEFORE);
		expect(await state(user)).toEqual({
			claimed: false,
			eligible: false,
			packetId: null,
			year: null,
		});
		const res = await claim(user);
		expect(res.status).toBe(409);
		expect(res.json.error?.code).toBe("RED_PACKET_CLOSED");
		expect(await claimsOf(user)).toBe(0);
		expect(await packetsOf(user)).toEqual([]);
	});

	for (const [name, now] of [
		["the first moment of 6 February", FIRST_MOMENT],
		["the last moment of 20 February", LAST_MOMENT],
	] as const) {
		test(`${name}: one packet`, async () => {
			const user = await playerAt(now);
			expect(await state(user)).toEqual({
				claimed: false,
				eligible: true,
				packetId: null,
				year: 2027,
			});
			const res = await claim(user);
			expect(res.status).toBe(200);
			expect(res.json).toEqual({ year: 2027 });
			const held = await packetsOf(user);
			expect(held).toHaveLength(1);
			expect(await state(user)).toEqual({
				claimed: true,
				eligible: true,
				packetId: held[0] ?? "",
				year: 2027,
			});
		});
	}

	test("the moment after the festival: too late", async () => {
		const user = await playerAt(OVER);
		expect((await state(user)).year).toBeNull();
		const res = await claim(user);
		expect(res.status).toBe(409);
		expect(res.json.error?.code).toBe("RED_PACKET_CLOSED");
		expect(await claimsOf(user)).toBe(0);
		expect(await packetsOf(user)).toEqual([]);
	});
});

describe("who gets a red packet", () => {
	test("one second under 5 hours of play is refused, 5 hours is enough", async () => {
		const user = await playerAt(FESTIVAL, RED_PACKET_PLAY_SECONDS - 1);
		expect(await state(user)).toMatchObject({ eligible: false, year: 2027 });
		const refused = await claim(user);
		expect(refused.status).toBe(409);
		expect(refused.json.error?.code).toBe("RED_PACKET_NEED_PLAY");
		expect(await claimsOf(user)).toBe(0);
		expect(await packetsOf(user)).toEqual([]);

		await setPlayed(user, RED_PACKET_PLAY_SECONDS);
		expect(await state(user)).toMatchObject({ eligible: true });
		await takePacket(user);
	});

	test("a banned account gets nothing", async () => {
		const user = await playerAt(FESTIVAL);
		await BanModel.create({
			permanent: true,
			reason: "test",
			steamId: user.steamId,
		});
		forgetBanLockouts(user.steamId);
		const read = await call("GET", PACKET, user);
		const taken = await claim(user);
		for (const res of [read, taken]) {
			expect(res.status).toBe(403);
			expect(res.json.error?.code).toBe("BANNED");
		}
		// The claim refuses by itself too, behind the gate of the whole site.
		await expect(claimRedPacket(owner(user))).rejects.toMatchObject({
			code: "RED_PACKET_BANNED",
		});
		expect(await claimsOf(user)).toBe(0);
		expect(await packetsOf(user)).toEqual([]);
	});

	test("signed out: 401", async () => {
		setSystemTime(FESTIVAL);
		expect((await call("GET", PACKET, null)).status).toBe(401);
		expect((await call("POST", PACKET, null)).status).toBe(401);
	});
});

describe("one red packet per player and year", () => {
	test("claims at the same moment give one packet", async () => {
		const user = await playerAt(FESTIVAL);
		const answers = await Promise.all(
			Array.from({ length: AT_ONCE }, () => claim(user))
		);
		const refused = answers.filter((a) => a.status !== 200);
		expect(refused).toHaveLength(AT_ONCE - 1);
		for (const res of refused) {
			expect(res.status).toBe(409);
			expect(res.json.error?.code).toBe("RED_PACKET_CLAIMED");
		}
		expect(await claimsOf(user)).toBe(1);
		expect(await packetsOf(user)).toHaveLength(1);
	});

	test("a retry of the same click gets the first answer, a new click a refusal", async () => {
		const user = await playerAt(FESTIVAL);
		const missing = await call("POST", PACKET, user, null);
		expect(missing.status).toBe(400);
		expect(missing.json.error?.code).toBe("IDEMPOTENCY_KEY_REQUIRED");

		const key = randomUUID();
		const first = await claim(user, key);
		expect(first).toEqual({
			json: { year: 2027 },
			replayed: false,
			status: 200,
		});
		expect(await claim(user, key)).toEqual({ ...first, replayed: true });
		const again = await claim(user);
		expect(again.status).toBe(409);
		expect(again.json.error?.code).toBe("RED_PACKET_CLAIMED");
		expect(await claimsOf(user)).toBe(1);
		expect(await packetsOf(user)).toHaveLength(1);
	});

	test("an opened packet does not free another one", async () => {
		const user = await playerAt(FESTIVAL);
		const packetId = await takePacket(user);
		expect((await open(user, packetId)).status).toBe(200);
		expect(await state(user)).toMatchObject({ claimed: true, packetId: null });
		const again = await claim(user);
		expect(again.json.error?.code).toBe("RED_PACKET_CLAIMED");
		await expectPaidOnce(user, packetId);
	});

	test("the next Lunar New Year gives a new one", async () => {
		const user = await playerAt(FESTIVAL);
		const first = await takePacket(user);

		const later = await backAt(user, NEXT_YEAR);
		expect(await state(later)).toMatchObject({ claimed: false, year: 2028 });
		const res = await claim(later);
		expect(res.status).toBe(200);
		expect(res.json).toEqual({ year: 2028 });
		expect((await claim(later)).json.error?.code).toBe("RED_PACKET_CLAIMED");
		const held = await packetsOf(later);
		expect(held).toHaveLength(2);
		expect(held).toContain(first);
		expect(await claimsOf(later)).toBe(2);
	});
});

describe("opening a red packet", () => {
	test("a retried click pays once and gets the same answer", async () => {
		const user = await playerAt(FESTIVAL);
		const packetId = await takePacket(user);
		const key = randomUUID();
		const first = await open(user, packetId, key);
		expect(first.status).toBe(200);
		expect(first.json.consumed).toBe(true);
		const again = await open(user, packetId, key);
		expect(again).toEqual({ ...first, replayed: true });
		await expectPaidOnce(user, packetId);
	});

	test("clicks at the same moment pay once", async () => {
		const user = await playerAt(FESTIVAL);
		const packetId = await takePacket(user);
		const answers = await Promise.all(
			Array.from({ length: AT_ONCE }, () => open(user, packetId))
		);
		expect(answers.filter((a) => a.status === 200)).toHaveLength(1);
		for (const { status } of answers) {
			// The others find no packet, or lose it while they open it.
			expect([200, 404, 409]).toContain(status);
		}
		await expectPaidOnce(user, packetId);
	});

	test("works long after the festival", async () => {
		const user = await playerAt(LAST_MOMENT);
		const packetId = await takePacket(user);
		const later = await backAt(user, MONTHS_LATER);
		expect((await state(later)).year).toBeNull();
		expect((await open(later, packetId)).status).toBe(200);
		await expectPaidOnce(later, packetId);
	});
});

describe("giving an unopened red packet away", () => {
	test("only the new owner can open it, once", async () => {
		const giver = await playerAt(FESTIVAL);
		const friend = await playerAt(FESTIVAL);
		const packetId = await takePacket(giver);
		await acceptOffer(actor(friend), await offerGift(giver, friend, packetId));
		expect(await packetsOf(giver)).toEqual([]);
		const [given = ""] = await packetsOf(friend);

		const refused = await open(giver, given);
		expect(refused.status).toBe(404);
		expect(refused.json.error?.code).toBe("ITEM_NOT_FOUND");
		expect(await paidTo(giver)).toEqual([]);
		// Giving it away does not give the giver another one.
		expect((await claim(giver)).json.error?.code).toBe("RED_PACKET_CLAIMED");

		expect((await open(friend, given)).status).toBe(200);
		expect((await open(friend, given)).status).toBe(404);
		await expectPaidOnce(friend, given);
		expect(await creditsOf(giver)).toBe(0);
		// A gift is not the friend's own packet of the year.
		await takePacket(friend);
	});

	test("opened while the offer waits: the friend gets nothing", async () => {
		const giver = await playerAt(FESTIVAL);
		const friend = await playerAt(FESTIVAL);
		const packetId = await takePacket(giver);
		const offerId = await offerGift(giver, friend, packetId);
		expect((await open(giver, packetId)).status).toBe(200);
		await expect(acceptOffer(actor(friend), offerId)).rejects.toMatchObject({
			code: "TRADE_INVALID",
		});
		await expectPaidOnce(giver, packetId);
		expect(await packetsOf(friend)).toEqual([]);
	});

	test("opened and accepted at the same moment: paid or given, never both", async () => {
		const giver = await playerAt(FESTIVAL);
		const friend = await playerAt(FESTIVAL);
		const packetId = await takePacket(giver);
		const offerId = await offerGift(giver, friend, packetId);
		const [opened, accepted] = await Promise.allSettled([
			open(giver, packetId),
			acceptOffer(actor(friend), offerId),
		]);
		const wasOpened =
			opened.status === "fulfilled" && opened.value.status === 200;
		expect(accepted.status).toBe(wasOpened ? "rejected" : "fulfilled");
		expect(await paidTo(giver)).toHaveLength(wasOpened ? 1 : 0);
		expect(await packetsOf(friend)).toHaveLength(wasOpened ? 0 : 1);
		expect(await packetsOf(giver)).toEqual([]);
	});
});

// The background part of a move to another Steam account (#246): it rewrites
// the old SteamID64, goes on where it stopped, gives up loudly, and never
// hides a row it could not change.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { randomUUID } from "node:crypto";
import type { AccountMoveResult } from "@hype/contracts/account-moves";

import {
	type Cast,
	call,
	db,
	errorCode,
	makeUser,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../../testing/staff-people-harness";
import type { SteamPath } from "./paths";
import type { SweepContext } from "./sweep";

const { steamPaths } = await import("./paths");
const { MAX_ATTEMPTS, resumeAccountMoves } = await import("./sweep");

const {
	AccountModel,
	AccountMoveModel,
	BanModel,
	ChatMessageModel,
	EmailAddressModel,
	OauthAccessTokenModel,
	RateLimitModel,
	SessionModel,
	TradeOfferModel,
	UserModel,
} = db;
/** Longer than the wait after a failed run. */
const LATER_MS = 11 * 60_000;

let cast: Cast;
let player: TestUser;
let target: TestUser;
let alerts: string[] = [];

const run = (over: Partial<SweepContext> = {}) =>
	resumeAccountMoves({
		alert: (kind) => {
			alerts.push(kind);
			return Promise.resolve();
		},
		log: () => undefined,
		now: new Date(),
		...over,
	});

const oneMove = () => AccountMoveModel.findOne({ userId: player.id }).lean();

const saysOf = (steamId: string) =>
	ChatMessageModel.collection.countDocuments({ steamId });

/** A field whose rows are not in the database: `model.collection` is a stub. */
const stubPath = (collection: Record<string, unknown>): SteamPath => ({
	collection: "stub",
	live: false,
	model: { collection } as unknown as SteamPath["model"],
	ownerPath: null,
	path: "steamId",
	segments: [{ list: false, name: "steamId" }],
});

const resume = () =>
	call("POST", `/api/admin/users/${player.id}/move/resume`, {
		key: randomUUID(),
		user: cast.root,
	});

beforeAll(async () => {
	cast = await setUpCast();
}, 60_000);
beforeEach(async () => {
	alerts = [];
	await Promise.all([
		AccountMoveModel.deleteMany({}),
		RateLimitModel.deleteMany({}),
	]);
	player = await makeUser("user");
	target = await makeUser("user");
	await AccountModel.create({
		accountId: target.steamId,
		providerId: "steam",
		userId: target.id,
	});
	const says = (message: string) => ({
		channel: "global",
		createdAt: new Date(),
		message,
		steamId: player.steamId,
		userId: new db.mongoose.Types.ObjectId(player.id),
	});
	await ChatMessageModel.collection.insertMany([says("one"), says("two")]);
	const res = await call("POST", `/api/admin/users/${player.id}/move`, {
		body: {
			confirm: target.steamId,
			reason: "Lost the old Steam account",
			toSteamId: target.steamId,
		},
		key: randomUUID(),
		user: cast.root,
	});
	expect(res.status).toBe(200);
});
afterAll(tearDown, 60_000);

describe("the background part of a move", () => {
	test("gives the player's history the new SteamID64, once", async () => {
		expect(await saysOf(player.steamId)).toBe(2);
		expect(await run()).toEqual({ done: 1, failed: 0, stopped: 0 });
		expect(await saysOf(player.steamId)).toBe(0);
		expect(await saysOf(target.steamId)).toBe(2);
		const move = await oneMove();
		expect(move).toMatchObject({
			lastError: null,
			rewritten: { chat_messages: 2 },
			status: "done",
		});
		expect(alerts).toEqual([]);
		expect(await run()).toEqual({ done: 0, failed: 0, stopped: 0 });
	});

	test("ends a sign-in the move could not see, once", async () => {
		const signIn = () =>
			SessionModel.create({
				expiresAt: new Date(Date.now() + 86_400_000),
				token: randomUUID(),
				userId: player.id,
			});
		const sessions = () => SessionModel.countDocuments({ userId: player.id });
		const broken = stubPath({
			updateMany: () => Promise.reject(new Error("no database")),
		});
		await signIn();
		await OauthAccessTokenModel.create({
			clientId: randomUUID(),
			expiresAt: new Date(Date.now() + 3_600_000),
			token: randomUUID(),
			userId: player.id,
		});
		await run({ paths: [broken] });
		expect(await sessions()).toBe(0);
		expect(
			await OauthAccessTokenModel.countDocuments({ userId: player.id })
		).toBe(0);
		expect((await oneMove())?.finishedPaths).toContain("step:sign-ins");
		// The player signs in again: a later run leaves that alone.
		await signIn();
		await run({ now: new Date(Date.now() + LATER_MS) });
		expect(await sessions()).toBe(1);
	});

	test("a stolen account: only what was added after the move is reported", async () => {
		await AccountMoveModel.updateOne(
			{ userId: player.id },
			{ $set: { removedLinks: [], removedSignIns: true } }
		);
		await run();
		expect(alerts).toEqual([]);
		await AccountMoveModel.updateOne(
			{ userId: player.id },
			{ $set: { finishedPaths: [], leaseUntil: null, status: "switched" } }
		);
		// A confirmation that was on its way while the move removed the address.
		await EmailAddressModel.create({
			address: "late@example.com",
			userId: player.id,
			verifiedAt: new Date(),
		});
		await run();
		expect(alerts).toEqual(["account-move-sign-ins"]);
	});

	test("tells staff about a trade opened during the move", async () => {
		await TradeOfferModel.create({
			partnerId: cast.member.id,
			senderId: player.id,
		});
		expect(await run()).toEqual({ done: 1, failed: 0, stopped: 0 });
		expect(alerts).toEqual(["account-move-open"]);
	});

	test("puts a ban written during the move on the player", async () => {
		await BanModel.create({
			lengthSeconds: 0,
			permanent: true,
			reason: "Aimbot",
			steamId: player.steamId,
		});
		await run();
		expect(await BanModel.countDocuments({ steamId: target.steamId })).toBe(1);
		expect((await UserModel.findById(player.id).lean())?.banned).toBe(true);
	});

	test("goes on where it was stopped", async () => {
		const stop = new AbortController();
		let calls = 0;
		const first = stubPath({
			updateMany: () => {
				calls += 1;
				stop.abort();
				return Promise.resolve({ modifiedCount: 3 });
			},
		});
		const chat = steamPaths().filter((at) => at.collection === "chat_messages");
		const paths = [first, ...chat];
		expect(await run({ paths, signal: stop.signal })).toEqual({
			done: 0,
			failed: 0,
			stopped: 1,
		});
		expect(await oneMove()).toMatchObject({ attempts: 0, status: "switched" });
		expect(await saysOf(player.steamId)).toBe(2);

		expect(await run({ paths })).toEqual({ done: 1, failed: 0, stopped: 0 });
		// The field it had finished is not done again.
		expect(calls).toBe(1);
		expect(await oneMove()).toMatchObject({
			rewritten: { chat_messages: 2, stub: 3 },
			status: "done",
		});
	});

	test("tells staff when it gives up, and Try again finishes it", async () => {
		const broken = stubPath({
			updateMany: () => Promise.reject(new Error("no database")),
		});
		const start = Date.now();
		for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
			const now = new Date(start + i * LATER_MS);
			// biome-ignore lint/performance/noAwaitInLoops: one run after another
			const counts = await run({ now, paths: [broken] });
			expect(counts).toEqual({ done: 0, failed: 1, stopped: 0 });
			expect(alerts).toHaveLength(i + 1 < MAX_ATTEMPTS ? 0 : 1);
		}
		expect(alerts).toEqual(["account-move-failed"]);
		const failed = await oneMove();
		expect(failed?.status).toBe("failed");
		// Staff read this: the error itself is only in the server log.
		expect(failed?.lastError).toContain("server log");
		expect(failed?.lastError).not.toContain("no database");

		const res = await resume();
		expect(res.status).toBe(200);
		const { move } = (await res.json()) as AccountMoveResult;
		expect(move.status).toBe("switched");
		expect(await run()).toEqual({ done: 1, failed: 0, stopped: 0 });
		expect(await saysOf(player.steamId)).toBe(0);

		const again = await resume();
		expect(again.status).toBe(409);
		expect(await errorCode(again)).toBe("NOTHING_TO_RESUME");
	});

	test("counts and reports a row the new account already has", async () => {
		const taken = () =>
			Promise.reject(Object.assign(new Error("duplicate"), { code: 11_000 }));
		const clashing = stubPath({
			find: () => ({ toArray: () => Promise.resolve([{ _id: "row" }]) }),
			updateMany: taken,
			updateOne: taken,
		});
		expect(await run({ paths: [clashing] })).toEqual({
			done: 1,
			failed: 0,
			stopped: 0,
		});
		expect(await oneMove()).toMatchObject({
			clashes: { stub: 1 },
			status: "done",
		});
		expect(alerts).toEqual(["account-move-rest"]);
	});

	test("reports what reached the locked account in the meantime", async () => {
		await db.ProfileModel.updateOne(
			{ userId: target.id },
			{ $set: { credits: 5 } }
		);
		await run();
		const move = await oneMove();
		expect(move?.status).toBe("done");
		expect(move?.lastError).toContain("profiles (1)");
		expect(alerts).toEqual(["account-move-rest"]);
	});
});

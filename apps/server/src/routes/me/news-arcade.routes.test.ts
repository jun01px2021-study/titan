// HTTP checks of what the arcade, the lotteries, Secret Santa and the Updates
// page hold for a player on /api/me/news (#1869). Only games somebody plays
// ask for them, and the games of chance never call a player under 18.
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { createHmac } from "node:crypto";

import { FARM_RULES, farmCrop } from "@hype/contracts/farm-catalog";
import { utcDay } from "@hype/contracts/utc-day";
import { NEWS_PATH, type NewsSection } from "@hype/contracts/whats-new";
import { newsSchema } from "@hype/contracts/whats-new-schema";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	FarmPlotModel,
	FortuneBoardModel,
	LotteryModel,
	LotteryTicketModel,
	mongoose,
	ProfileModel,
	SecretSantaEventModel,
	SecretSantaParcelModel,
	SectionSeenModel,
	SessionModel,
	UpdateEntryModel,
	UserModel,
} = await import("@hype/db");
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");
const { setAgeChecksForTests } = await import("../../lib/age-checks");
const { clearCache } = await import("../../services/stats/cache");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const HOUR = 3_600_000;

interface Device {
	cookie: string;
}
interface TestUser extends Device {
	id: string;
	steamId: string;
}

async function login(userId: string): Promise<Device> {
	const ctx = await auth.$context;
	const session = await ctx.internalAdapter.createSession(userId);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
	};
}

let seq = 0;
async function makeUser(): Promise<TestUser> {
	seq += 1;
	const steamId = String(76_561_198_360_000_000n + BigInt(seq));
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `arcade-${seq}`,
			steamId,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `arcade-${seq}`,
		steamId,
		userId: new mongoose.Types.ObjectId(user.id),
	});
	return { id: user.id, steamId, ...(await login(user.id)) };
}

const call = (method: string, path: string, as?: Device, body?: unknown) =>
	app.request(path, {
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
		headers: {
			"content-type": "application/json",
			"idempotency-key": crypto.randomUUID(),
			origin: ORIGIN,
			...(as ? { cookie: as.cookie } : {}),
		},
		method,
	});

/** The news as a request a minute later reads it: the lists are read again. */
async function read(as: Device) {
	clearCache("whats-new:");
	const res = await call("GET", NEWS_PATH, as);
	expect(res.status).toBe(200);
	return newsSchema.parse(await res.json());
}

const section = async (as: Device, id: NewsSection) =>
	(await read(as)).sections.find((one) => one.id === id);

const see = (as: Device, id: NewsSection, at: string) =>
	call("PUT", `${NEWS_PATH}/seen`, as, { at, section: id });

/** The same player, `hours` after they signed up. */
async function aged(user: TestUser, hours: number): Promise<TestUser> {
	await UserModel.collection.updateOne(
		{ _id: new mongoose.Types.ObjectId(user.id) },
		{ $set: { createdAt: new Date(Date.now() - hours * HOUR) } }
	);
	return { ...user, ...(await login(user.id)) };
}

const idOf = (user: TestUser) => new mongoose.Types.ObjectId(user.id);

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all([
		UserModel.init(),
		ProfileModel.init(),
		SessionModel.init(),
		SectionSeenModel.init(),
	]);
}, 60_000);

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

afterEach(() => {
	setAgeChecksForTests(false);
});

const ago = (hours: number) => new Date(Date.now() - hours * HOUR);
const DAY = 24;

/** The same player with an answer to the age questions. */
async function answered(user: TestUser, ageBracket: string): Promise<TestUser> {
	await UserModel.collection.updateOne(
		{ _id: idOf(user) },
		{ $set: { ageBracket } }
	);
	return { ...user, ...(await login(user.id)) };
}

describe("the farm", () => {
	const crop = (water: number, plantedAt = ago(2)) => ({
		cropId: "squash",
		plantedAt,
		runId: new mongoose.Types.ObjectId(),
		water,
	});
	const plot = (user: TestUser, fields: Record<string, unknown>) =>
		FarmPlotModel.create({
			checkInDay: utcDay(new Date()),
			dripsAt: new Date(),
			steamId: user.steamId,
			userId: idOf(user),
			...fields,
		});
	const todo = async (user: TestUser) =>
		(await section(user, "arcade"))?.todo ?? [];

	test("asks nothing of who has no farm or left it long ago", async () => {
		const [none, gone] = [await makeUser(), await makeUser()];
		await plot(gone, {
			checkInDay: utcDay(ago(60 * DAY)),
			crop: crop(1, ago(60 * DAY)),
			drips: FARM_RULES.regenCap,
		});
		expect(await todo(none)).toEqual([]);
		expect(await todo(gone)).toEqual([]);
	});

	test("the check-in waits until it is done today", async () => {
		const user = await makeUser();
		await plot(user, { checkInDay: utcDay(ago(DAY)) });
		expect(await todo(user)).toEqual([
			{ id: "/arcade/farm", kind: "farm-check-in" },
		]);
		await see(user, "arcade", new Date().toISOString());
		expect(await todo(user)).toHaveLength(1);
		const res = await call("POST", "/api/farm/check-in", user, {});
		expect(res.status).toBe(200);
		expect(await todo(user)).toEqual([]);
	});

	test("a ripe crop waits, also for who left the farm", async () => {
		const user = await makeUser();
		await plot(user, {
			checkInDay: utcDay(ago(60 * DAY)),
			crop: crop(farmCrop("squash").water, ago(60 * DAY)),
		});
		expect(await todo(user)).toEqual([
			{ id: "/arcade/farm", kind: "farm-harvest" },
		]);
	});

	test("a growing crop asks for water when the tank is full", async () => {
		const user = await makeUser();
		await plot(user, { crop: crop(1), drips: 0 });
		expect(await todo(user)).toEqual([]);
		await FarmPlotModel.updateOne(
			{ userId: idOf(user) },
			{ $set: { drips: FARM_RULES.regenCap } }
		);
		expect(await todo(user)).toEqual([
			{ id: "/arcade/farm", kind: "farm-water" },
		]);
	});
});

describe("Fort Fortune", () => {
	const board = (user: TestUser, fields: Record<string, unknown>) =>
		FortuneBoardModel.create({
			checkInDay: utcDay(ago(DAY)),
			lastSpinAt: ago(DAY),
			spinsAt: new Date(),
			steamId: user.steamId,
			userId: idOf(user),
			...fields,
		});

	test("the daily bonus waits for who plays, not for who never spun", async () => {
		const [plays, never, done] = [
			await makeUser(),
			await makeUser(),
			await makeUser(),
		];
		await board(plays, {});
		await board(never, { lastSpinAt: null });
		await board(done, { checkInDay: utcDay(new Date()) });
		expect((await section(plays, "arcade"))?.todo).toEqual([
			{ id: "/arcade/fortune", kind: "fortune-check-in" },
		]);
		expect(await section(never, "arcade")).toBeUndefined();
		expect(await section(done, "arcade")).toBeUndefined();
	});

	test("never calls a player under 18", async () => {
		const young = await answered(await makeUser(), "under18");
		const grown = await answered(await makeUser(), "18plus");
		await board(young, {});
		await board(grown, {});
		setAgeChecksForTests(true);
		expect(await section(young, "arcade")).toBeUndefined();
		expect((await section(grown, "arcade"))?.todo).toHaveLength(1);
	});
});

describe("lottery results", () => {
	async function drawn(players: TestUser[]) {
		const lottery = await LotteryModel.create({
			clientSeed: "client",
			drawAt: ago(1),
			endedAt: ago(1),
			number: 1,
			serverSeed: "server",
			serverSeedHash: "h".repeat(64),
			startedAt: ago(30 * DAY),
			status: "drawn",
		});
		await LotteryTicketModel.create(
			players.map((user, i) => ({
				lotteryId: lottery._id,
				ticket: i + 1,
				userId: idOf(user),
			}))
		);
		return String(lottery._id);
	}

	test("are new for ticket holders until they are seen", async () => {
		const played = await aged(await makeUser(), 5);
		const other = await aged(await makeUser(), 5);
		const id = await drawn([played]);
		const news = await section(played, "lottery");
		expect(news).toMatchObject({ count: 1, ids: [id] });
		expect(await section(other, "lottery")).toBeUndefined();
		await see(played, "lottery", new Date().toISOString());
		expect(await section(played, "lottery")).toBeUndefined();
	});

	test("are not shown to a player under 18", async () => {
		const young = await answered(await aged(await makeUser(), 5), "under18");
		await drawn([young]);
		setAgeChecksForTests(true);
		expect(await section(young, "lottery")).toBeUndefined();
	});
});

describe("the Secret Santa gift", () => {
	const event = (opensAt: Date) =>
		SecretSantaEventModel.create({
			deliverAt: new Date(Date.now() + 5 * DAY * HOUR),
			finalizedAt: ago(2),
			minItemValueCents: 100,
			opensAt,
			signupClosesAt: ago(3),
			signupOpensAt: ago(10 * DAY),
			year: new Date().getUTCFullYear(),
		});
	async function gift(
		to: TestUser,
		eventId: Awaited<ReturnType<typeof event>>["_id"]
	) {
		const from = await makeUser();
		return await SecretSantaParcelModel.create({
			eventId,
			live: true,
			recipientId: idOf(to),
			santaId: idOf(from),
			santaSteamId: from.steamId,
		});
	}

	test("waits from opening day until it is opened", async () => {
		const [user, other] = [await makeUser(), await makeUser()];
		const parcel = await gift(user, (await event(ago(1)))._id);
		expect(await section(user, "santa")).toMatchObject({
			claim: true,
			todo: [{ id: String(parcel._id), kind: "santa-gift" }],
		});
		expect(await section(other, "santa")).toBeUndefined();
		await SecretSantaParcelModel.updateOne(
			{ _id: parcel._id },
			{ $set: { state: "opened" } }
		);
		expect(await section(user, "santa")).toBeUndefined();
	});

	test("says nothing before opening day", async () => {
		const user = await makeUser();
		const opens = new Date(Date.now() + HOUR);
		await gift(user, (await event(opens))._id);
		expect(await section(user, "santa")).toBeUndefined();
	});
});

describe("updates", () => {
	const entry = (type: "event" | "patch", date: Date) =>
		UpdateEntryModel.create({
			date,
			slug: `entry-${type}`,
			source: { id: type, kind: "hype-blog", url: "https://titan.tf/blog" },
			summary: "What changed.",
			title: `A ${type} entry`,
			type,
		});

	test("new entries count, events are left to their own row", async () => {
		const user = await aged(await makeUser(), 5);
		const patch = await entry("patch", ago(1));
		await entry("event", ago(1));
		expect(await section(user, "updates")).toMatchObject({
			count: 1,
			ids: [String(patch._id)],
		});
		await see(user, "updates", new Date().toISOString());
		expect(await section(user, "updates")).toBeUndefined();
	});
});

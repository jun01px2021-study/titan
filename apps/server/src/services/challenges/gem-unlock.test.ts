// Packs to unlock with gems (#190, #751): one payment per player, the price
// the page showed or none, nothing half done, and nobody gets one for free
// before its free day. Against the local replica set (throwaway database).
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRequirementModel,
	ChallengeSetModel,
	GamePresenceModel,
	LedgerEntryModel,
	mongoose,
	ProfileModel,
	UserChallengeModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { acceptSet } from "./activation";
import { startLiveSets } from "./auto-start";
import { ChallengeError } from "./errors";
import { unlockSet } from "./gem-unlock";
import { buildHub } from "./hub";

setDefaultTimeout(60_000);

const HOUR = 3_600_000;
const PRICE = 500;
const NOW = new Date();
const inHours = (hours: number) => new Date(NOW.getTime() + hours * HOUR);

let count = 0;
async function makePlayer(gems: number) {
	count += 1;
	const actor = {
		steamId: String(76_561_198_700_000_000n + BigInt(count)),
		userId: new mongoose.Types.ObjectId(),
	};
	await ProfileModel.create({ ...actor, gems, name: `Player ${count}` });
	return actor;
}

type Player = Awaited<ReturnType<typeof makePlayer>>;

/** The player is on a server: the auto-start job looks at them. */
const online = (player: Player) =>
	GamePresenceModel.create({
		endedAt: null,
		installId: "install-1",
		lastSeenAt: NOW,
		serverId: new mongoose.Types.ObjectId(),
		sessionId: `install-1:${player.steamId}`,
		startedAt: inHours(-1),
		...player,
	});

async function makePack(
	name: string,
	gate: { freeAt?: Date | null; gemPrice?: number } = { gemPrice: PRICE }
) {
	const category = await ChallengeCategoryModel.create({
		enabled: true,
		name: `Group of ${name}`,
	});
	const set = await ChallengeSetModel.create({
		categoryId: category._id,
		enabled: true,
		name,
		unlockAt: inHours(-1),
		...gate,
	});
	await ChallengeModel.insertMany(
		[1, 2, 3].map((n) => ({
			name: `${name} ${n}`,
			points: 10,
			setId: set._id,
			unlockAt: inHours(-1),
		}))
	);
	return set._id;
}

const rowsOf = (player: Player) =>
	UserChallengeModel.countDocuments({ userId: player.userId });
const gemsOf = async (player: Player) =>
	(await ProfileModel.findOne({ userId: player.userId }).lean())?.gems;

/** Refused with `code`: nothing paid and no goal given. */
async function refused(promise: Promise<unknown>, code: string) {
	const error = await promise.then(
		() => null,
		(e: unknown) => e
	);
	expect(error).toBeInstanceOf(ChallengeError);
	expect((error as ChallengeError).code as string).toBe(code);
}

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await Promise.all(
		Object.values(mongoose.models).map((m) =>
			m.createCollection().then(() => m.syncIndexes())
		)
	);
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await Promise.all(
		// Through the driver: an append-only model refuses a Mongoose deleteMany.
		Object.values(mongoose.models).map((m) => m.collection.deleteMany({}))
	);
});

describe("unlockSet", () => {
	test("takes the gems once and starts every goal", async () => {
		const player = await makePlayer(1200);
		const pack = await makePack("Week 12");
		expect(await unlockSet(player, pack, PRICE)).toMatchObject({
			activeCount: 3,
			setName: "Week 12",
			status: "unlocked",
		});
		expect(await gemsOf(player)).toBe(700);
		expect(await rowsOf(player)).toBe(3);
		const [entry, ...more] = await LedgerEntryModel.find({
			userId: player.userId,
		}).lean();
		expect(more).toEqual([]);
		expect(entry).toMatchObject({ reason: "challenges.unlock" });

		await refused(unlockSet(player, pack, PRICE), "ALREADY_ACCEPTED");
		expect(await gemsOf(player)).toBe(700);
	});

	test("two clicks at once pay once", async () => {
		const player = await makePlayer(5000);
		const pack = await makePack("Act I");
		const results = await Promise.allSettled(
			[1, 2, 3].map(() => unlockSet(player, pack, PRICE))
		);
		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		expect(await gemsOf(player)).toBe(4500);
		expect(await rowsOf(player)).toBe(3);
	});

	test("too few gems: no goals and nothing taken", async () => {
		const player = await makePlayer(PRICE - 1);
		const pack = await makePack("Week 12");
		await expect(unlockSet(player, pack, PRICE)).rejects.toMatchObject({
			code: "INSUFFICIENT_FUNDS",
		});
		expect(await gemsOf(player)).toBe(PRICE - 1);
		expect(await rowsOf(player)).toBe(0);
	});

	test("another price than the page showed is refused", async () => {
		const player = await makePlayer(5000);
		const pack = await makePack("Week 12");
		await refused(unlockSet(player, pack, 400), "PRICE_CHANGED");
		// Free by now: nothing to pay.
		const free = await makePack("Week 11", {
			freeAt: inHours(-1),
			gemPrice: PRICE,
		});
		await refused(unlockSet(player, free, PRICE), "PRICE_CHANGED");
		expect(await gemsOf(player)).toBe(5000);
		expect(await rowsOf(player)).toBe(0);
	});

	test("packs to finish first still come first", async () => {
		const player = await makePlayer(5000);
		const first = await makePack("Act I", {});
		const second = await makePack("Act II");
		await ChallengeRequirementModel.create({
			requiredSetId: first,
			setId: second,
		});
		await refused(unlockSet(player, second, PRICE), "REQUIREMENTS_UNMET");
		expect(await gemsOf(player)).toBe(5000);
	});
});

describe("before it is unlocked", () => {
	test("it cannot be accepted for free and shows its price", async () => {
		const player = await makePlayer(1000);
		const pack = await makePack("Week 12", {
			freeAt: inHours(24),
			gemPrice: PRICE,
		});
		await refused(acceptSet(player, pack), "GEMS_NEEDED");
		const shown = async () =>
			(await buildHub(player.userId)).categories.flatMap((c) => c.sets)[0];
		expect(await shown()).toMatchObject({
			buckets: ["available"],
			freeAt: inHours(24).toISOString(),
			gemPrice: PRICE,
		});
		await unlockSet(player, pack, PRICE);
		const mine = await shown();
		expect(mine?.buckets).toEqual(["active"]);
		expect(mine?.gemPrice).toBeUndefined();
	});

	test("it starts on its own for its owners only, until its free day", async () => {
		const [owner, other] = [await makePlayer(1000), await makePlayer(1000)];
		await Promise.all([online(owner), online(other)]);
		const pack = await makePack("Week 12", {
			freeAt: inHours(24),
			gemPrice: PRICE,
		});
		await unlockSet(owner, pack, PRICE);
		// A goal added later reaches the players who have the pack.
		await ChallengeModel.create({
			name: "Week 12 4",
			points: 10,
			setId: pack,
			unlockAt: inHours(-1),
		});
		await startLiveSets(NOW);
		expect(await rowsOf(owner)).toBe(4);
		expect(await rowsOf(other)).toBe(0);

		await ChallengeSetModel.updateOne(
			{ _id: pack },
			{ $set: { freeAt: inHours(-1) } }
		);
		await startLiveSets(NOW);
		expect(await rowsOf(other)).toBe(4);
		expect(await gemsOf(other)).toBe(1000);
	});
});

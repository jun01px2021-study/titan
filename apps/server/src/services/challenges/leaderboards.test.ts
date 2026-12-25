// The leaderboards of one step and of a whole campaign, against the local
// replica set (throwaway database).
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
	ChallengeSetModel,
	mongoose,
	UserChallengeModel,
} from "@hype/db";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { challengeLeaderboard, setLeaderboard } from "./leaderboards";

const HOUR = 3_600_000;

setDefaultTimeout(60_000);

const newUser = (n: number) => ({
	steamId: String(76_561_198_000_000_000n + BigInt(n)),
	userId: new mongoose.Types.ObjectId(),
});

async function makeSet(options: { challenges: number }) {
	const category = await ChallengeCategoryModel.create({ name: "General" });
	const set = await ChallengeSetModel.create({
		categoryId: category._id,
		enabled: true,
		name: `Set ${new mongoose.Types.ObjectId().toHexString()}`,
		unlockAt: new Date(Date.now() - HOUR),
	});
	const challenges = await ChallengeModel.insertMany(
		Array.from({ length: options.challenges }, (_, i) => ({
			name: `Challenge ${i}`,
			points: 10,
			setId: set._id,
			unlockAt: new Date(Date.now() - HOUR),
		}))
	);
	return { challenges, set };
}

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await Promise.all(
		[
			ChallengeCategoryModel,
			ChallengeModel,
			ChallengeSetModel,
			UserChallengeModel,
		].map((m) => m.createCollection().then(() => m.syncIndexes()))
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

describe("leaderboards", () => {
	test("a challenge lists only who completed it, ranked over the pages", async () => {
		const { challenges, set } = await makeSet({ challenges: 1 });
		const [challenge] = challenges;
		if (!challenge) {
			throw new Error("no challenge");
		}
		const base = Date.now() - 10 * HOUR;
		// Inserted so that natural order puts the first finisher last.
		const users = Array.from({ length: 8 }, (_, i) => newUser(500 + i));
		await UserChallengeModel.insertMany(
			users.map((u, i) => ({
				challengeId: challenge._id,
				// 4 has no date (an old import), 5 to 7 finished in reverse.
				completedAt: i >= 5 ? new Date(base + (10 - i) * HOUR) : null,
				pinned: i === 7,
				progress: i >= 4 ? 10 : i,
				receivedAt: new Date(base),
				setId: set._id,
				status: i >= 4 ? "completed" : "active",
				steamId: u.steamId,
				userId: u.userId,
			}))
		);
		const first = await challengeLeaderboard(challenge._id, { limit: 3 });
		expect(first.participants).toBe(4);
		expect(first.rows.map((r) => r.rank)).toEqual([1, 2, 3]);
		expect(first.rows.map((r) => r.timeTakenSeconds)).toEqual(
			[3, 4, 5].map((hours) => (hours * HOUR) / 1000)
		);
		const second = await challengeLeaderboard(challenge._id, {
			limit: 3,
			page: 2,
		});
		expect(second.participants).toBe(4);
		expect(second.rows).toMatchObject([
			{ completedAt: null, rank: 4, timeTakenSeconds: null },
		]);
	});

	test("a challenge nobody completed has an empty board", async () => {
		const { challenges, set } = await makeSet({ challenges: 1 });
		const u = newUser(520);
		await UserChallengeModel.create({
			challengeId: challenges[0]?._id,
			progress: 3,
			setId: set._id,
			steamId: u.steamId,
			userId: u.userId,
		});
		const board = await challengeLeaderboard(String(challenges[0]?._id));
		expect(board).toMatchObject({ participants: 0, rows: [] });
	});

	/** One player's rows of a set: when each step was done; undefined: not. */
	const playerRows = (
		{ challenges, set }: Awaited<ReturnType<typeof makeSet>>,
		n: number,
		receivedAt: Date,
		done: (Date | null | undefined)[]
	) => {
		const u = newUser(n);
		return challenges.map((ch, j) => ({
			challengeId: ch._id,
			completedAt: done[j] ?? null,
			progress: 0,
			receivedAt,
			setId: set._id,
			status: done[j] === undefined ? "active" : "completed",
			steamId: u.steamId,
			userId: u.userId,
		}));
	};

	test("a campaign lists only who completed it all, ranked over the pages", async () => {
		const made = await makeSet({ challenges: 2 });
		const start = new Date(Date.now() - 20 * HOUR);
		const at = (hours: number) => new Date(start.getTime() + hours * HOUR);
		await UserChallengeModel.insertMany([
			// Finished with the later of the two steps, in either order.
			...playerRows(made, 600, start, [at(1), at(9)]),
			...playerRows(made, 601, start, [at(6), at(2)]),
			// An old import without dates comes last.
			...playerRows(made, 602, start, [null, null]),
			...playerRows(made, 603, start, [at(4), at(3)]),
			// Started, and one of two done: not on the board.
			...playerRows(made, 604, start, []),
			...playerRows(made, 605, start, [at(1)]),
		]);
		const first = await setLeaderboard(made.set._id, { limit: 3 });
		expect(first.participants).toBe(4);
		expect(first.rows.map((r) => r.rank)).toEqual([1, 2, 3]);
		expect(first.rows.map((r) => r.completedAt)).toEqual(
			[4, 6, 9].map((hours) => at(hours).toISOString())
		);
		expect(first.rows.map((r) => r.timeTakenSeconds)).toEqual(
			[4, 6, 9].map((hours) => (hours * HOUR) / 1000)
		);
		const second = await setLeaderboard(made.set._id, { limit: 3, page: 2 });
		expect(second.participants).toBe(4);
		expect(second.rows).toMatchObject([
			{ completedAt: null, rank: 4, timeTakenSeconds: null },
		]);
	});

	test("an any-N-of-M campaign is completed at its Nth step", async () => {
		const made = await makeSet({ challenges: 4 });
		await ChallengeSetModel.updateOne(
			{ _id: made.set._id },
			{ rewardRequirement: 3 }
		);
		const start = new Date(Date.now() - 20 * HOUR);
		const at = (hours: number) => new Date(start.getTime() + hours * HOUR);
		await UserChallengeModel.insertMany([
			// All four done: the third one counts, not the last.
			...playerRows(made, 700, start, [at(9), at(1), at(5), at(2)]),
			...playerRows(made, 701, start, [at(1), at(2), at(3)]),
			...playerRows(made, 702, start, [at(1), at(2)]),
		]);
		const board = await setLeaderboard(made.set._id);
		expect(board.participants).toBe(2);
		expect(board.rows.map((r) => r.completedAt)).toEqual(
			[3, 5].map((hours) => at(hours).toISOString())
		);
	});

	test("a campaign nobody completed has an empty board", async () => {
		const made = await makeSet({ challenges: 2 });
		await UserChallengeModel.insertMany(
			playerRows(made, 720, new Date(), [new Date()])
		);
		const none = { participants: 0, rows: [] };
		expect(await setLeaderboard(made.set._id)).toMatchObject(none);
		const empty = await makeSet({ challenges: 0 });
		expect(await setLeaderboard(empty.set._id)).toMatchObject(none);
	});
});

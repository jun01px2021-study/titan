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

	test("set rows are ordered in the database before the row cap", async () => {
		const { challenges, set } = await makeSet({ challenges: 2 });
		const now = Date.now();
		const docs = Array.from({ length: 6 }, (_, i) => {
			const u = newUser(600 + i);
			// i < 3: nothing completed; i >= 3: one of two completed.
			return challenges.map((ch, j) => ({
				challengeId: ch._id,
				progress: 0,
				receivedAt: new Date(now - (i + 1) * HOUR),
				setId: set._id,
				status: i >= 3 && j === 0 ? "completed" : "active",
				steamId: u.steamId,
				userId: u.userId,
			}));
		}).flat();
		await UserChallengeModel.insertMany(docs);
		const board = await setLeaderboard(set._id, { limit: 3 });
		expect(board.participants).toBe(6);
		expect(board.rows.map((r) => r.completed)).toEqual([1, 1, 1]);
		// Ties broken by start time ascending.
		const started = board.rows.map((r) => r.receivedAt);
		expect([...started].sort()).toEqual(started);
	});

	test("an any-N-of-M set row is completed at its requirement", async () => {
		const { challenges, set } = await makeSet({ challenges: 4 });
		await ChallengeSetModel.updateOne(
			{ _id: set._id },
			{ rewardRequirement: 3 }
		);
		const u = newUser(700);
		await UserChallengeModel.insertMany(
			challenges.map((ch, j) => ({
				challengeId: ch._id,
				progress: 0,
				receivedAt: new Date(),
				setId: set._id,
				status: j < 3 ? "completed" : "active",
				steamId: u.steamId,
				userId: u.userId,
			}))
		);
		const board = await setLeaderboard(set._id);
		expect(board.rows).toHaveLength(1);
		expect(board.rows[0]?.completed).toBe(3);
		expect(board.rows[0]?.total).toBe(4);
		expect(board.rows[0]?.status).toBe("completed");
	});
});

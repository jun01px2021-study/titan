// The title "Record Holder" (#1980): it goes to the players with the best time
// of a board, and goes when the time is beaten or stops counting.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { NotificationModel, NovusMissionCompletionModel, StoreItemModel } =
	await import("@hype/db");
const { RECORD_HOLDER_TITLE_KEY } = await import("@hype/contracts/title-keys");
await import("../../services");
const { activeTitleKeys, ensureGrant } = await import("./grants");
const { syncRecordHolders } = await import("./record-holder");
const t = await import("./testing");

type Player = Awaited<ReturnType<typeof t.makePlayer>>;

const KEY = RECORD_HOLDER_TITLE_KEY;
const FIELD = {
	map: "mvm_ma_test",
	popfile: "mvm_ma_test_expert",
	teamSize: 1,
	x1000: false,
};

let runs = 0;

/** A ranked run of each player's team; its session id. */
async function play(
	team: readonly Player[],
	time: number,
	extra: Record<string, unknown> = {}
): Promise<string> {
	runs += 1;
	const sessionId = runs.toString(16).padStart(24, "e");
	await NovusMissionCompletionModel.insertMany(
		team.map(({ steamId }) => ({
			...FIELD,
			completedAt: new Date(Date.now() - 1000 * (1000 - runs)),
			sessionId,
			steamId,
			time,
			unranked: "",
			waves: 4,
			wavesPlayed: 4,
			...extra,
		}))
	);
	return sessionId;
}

const holds = async (player: Player) =>
	(await activeTitleKeys(player.userId)).includes(KEY);
const changes = async () => {
	const { titlesFailed, titlesGiven, titlesTaken } = await syncRecordHolders();
	expect(titlesFailed).toBe(0);
	return [titlesGiven, titlesTaken];
};

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
});

describe("Record Holder", () => {
	test("goes to the whole team with the best time, once", async () => {
		const [a, b, c] = await t.makePlayers(3);
		await play([a, b], 100);
		// Nobody else on the board yet.
		expect(await changes()).toEqual([0, 0]);
		await play([c], 120);
		expect(await changes()).toEqual([2, 0]);
		expect(await changes()).toEqual([0, 0]);
		expect(await Promise.all([a, b, c].map(holds))).toEqual([
			true,
			true,
			false,
		]);
		expect(
			await StoreItemModel.findOne({ titleKey: KEY }).lean()
		).toMatchObject({ name: "Title: Record Holder" });
		expect(
			await NotificationModel.countDocuments({ type: "title.granted" })
		).toBe(2);
	});

	test("moves when the time is beaten, and stays while another one stands", async () => {
		const [a, b] = await t.makePlayers(2);
		await play([a], 100);
		await play([b], 120);
		await play([a], 100, { x1000: true });
		await play([b], 120, { x1000: true });
		expect(await changes()).toEqual([1, 0]);
		await play([b], 90);
		expect(await changes()).toEqual([1, 0]);
		await play([b], 90, { x1000: true });
		expect(await changes()).toEqual([0, 1]);
		expect(await Promise.all([a, b].map(holds))).toEqual([false, true]);
	});

	test("goes when the run is found invalid", async () => {
		const [a, b, c] = await t.makePlayers(3);
		const sessionId = await play([a], 100);
		await play([b], 110);
		await play([c], 120);
		await changes();
		await NovusMissionCompletionModel.updateMany(
			{ sessionId },
			{ $set: { invalid: "cheats", unranked: "cheats" } }
		);
		expect(await changes()).toEqual([1, 1]);
		expect(await Promise.all([a, b, c].map(holds))).toEqual([
			false,
			true,
			false,
		]);
	});

	test("is not for too few waves, a banned player or one staff gave it", async () => {
		const [a, b, c, d] = await t.makePlayers(4);
		await play([a], 100, { wavesPlayed: 1 });
		await play([b], 120);
		await play([c], 100, { x1000: true });
		await play([b], 120, { x1000: true });
		await t.banBySteam(c);
		expect(await changes()).toEqual([0, 0]);
		// A title staff gave by hand is never taken back.
		await ensureGrant({ key: KEY, source: "staff", userId: d.userId });
		expect(await changes()).toEqual([0, 0]);
		expect(await holds(d)).toBe(true);
	});
});

// #726: the play time players had before the game sent `play_time` is
// credited once to "Home for the Holidays", from the daily play buckets,
// against the local replica set (throwaway database).
import {
	afterAll,
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	ChallengeModel,
	GamePlaytimeDayModel,
	LawModuleModel,
	mongoose,
	UserChallengeModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { ensureSiteItems } from "../inventory/site-items";
import { ensureSeasonPack, SMISSMAS_2026 } from "./season-pack";
import { creditSeasonPlayTime } from "./season-play-time";

setDefaultTimeout(60_000);

const LIVE = new Date("2026-12-16T12:00:00.000Z");
const PACK = {
	...SMISSMAS_2026,
	expiresAt: new Date("2027-01-16T00:00:00.000Z"),
	unlockAt: LIVE,
};
const EXPIRES = new Date("2027-02-01T00:00:00.000Z");

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
	await ensureSiteItems();
	await LawModuleModel.insertMany(
		PACK.challenges.map((c) => ({ code: c.module, name: c.module }))
	);
	expect((await ensureSeasonPack(PACK, LIVE)).created).toBe(true);
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

/** The player's row of each pack challenge, by module code. */
async function give(steamId: string, receivedAt: Date) {
	const challenges = await ChallengeModel.find()
		.populate<{ lawModuleId: { code: string } }>("lawModuleId", "code")
		.lean();
	const userId = new mongoose.Types.ObjectId();
	const rows = await UserChallengeModel.insertMany(
		challenges.map((c) => ({
			challengeId: c._id,
			receivedAt,
			setId: c.setId,
			steamId,
			userId,
		}))
	);
	return Object.fromEntries(
		challenges.map((c, i) => [c.lawModuleId.code, rows[i]?._id])
	);
}

const played = (
	steamId: string,
	day: string,
	seconds: { afk?: number; blu?: number; red?: number; spectator?: number }
) =>
	GamePlaytimeDayModel.create({
		...seconds,
		day,
		expiresAt: EXPIRES,
		steamId,
	});

const progress = async (id: unknown) =>
	(await UserChallengeModel.findById(id).lean())?.progress;

test("full minutes on a team, AFK included, from the start day up to the update day", async () => {
	const a = await give("76561198000000001", LIVE);
	await played("76561198000000001", "2026-12-15", { red: 6000 });
	await played("76561198000000001", "2026-12-16", {
		afk: 600,
		blu: 1830,
		red: 3600,
		spectator: 9000,
	});
	await played("76561198000000001", "2026-12-17", { red: 119 });
	await played("76561198000000001", "2026-12-18", { red: 6000 });
	await UserChallengeModel.updateOne({ _id: a.kill }, { progress: 9 });

	const dry = await creditSeasonPlayTime({
		pack: PACK,
		until: "2026-12-18",
		write: false,
	});
	expect(dry).toEqual({
		alreadyCredited: 0,
		credited: 1,
		points: 92,
		scanned: 1,
	});
	expect(await progress(a.play_time)).toBe(0);

	// (3600 + 1830) s on 16 Dec (600 of them AFK count too) + 119 s on 17 Dec = 5549 s = 92 min.
	const run = await creditSeasonPlayTime({
		pack: PACK,
		until: "2026-12-18",
		write: true,
	});
	expect(run).toMatchObject({ credited: 1, points: 92 });
	expect(await progress(a.play_time)).toBe(92);
	expect(await progress(a.kill)).toBe(9);
	expect(await progress(a.heal)).toBe(0);

	const again = await creditSeasonPlayTime({
		pack: PACK,
		until: "2026-12-18",
		write: true,
	});
	expect(again).toMatchObject({ alreadyCredited: 1, credited: 0, points: 0 });
	expect(await progress(a.play_time)).toBe(92);
});

test("starts on the day the player got the pack and stops one point short of the goal", async () => {
	const late = await give(
		"76561198000000002",
		new Date("2026-12-17T20:00:00Z")
	);
	await played("76561198000000002", "2026-12-16", { red: 6000 });
	await played("76561198000000002", "2026-12-17", { red: 600 });
	const busy = await give("76561198000000003", LIVE);
	await played("76561198000000003", "2026-12-16", { red: 86_400 });
	await played("76561198000000003", "2026-12-17", { red: 86_400 });
	const done = await give("76561198000000004", LIVE);
	await played("76561198000000004", "2026-12-16", { red: 6000 });
	await UserChallengeModel.updateOne(
		{ _id: done.play_time },
		{ completedAt: new Date(), progress: 1200, status: "completed" }
	);

	const run = await creditSeasonPlayTime({
		pack: PACK,
		until: "2026-12-18",
		write: true,
	});
	expect(run).toMatchObject({ credited: 2, points: 10 + 1199, scanned: 2 });
	expect(await progress(late.play_time)).toBe(10);
	expect(
		await UserChallengeModel.findById(busy.play_time).lean()
	).toMatchObject({ progress: 1199, status: "active" });
	expect(await progress(done.play_time)).toBe(1200);
});

test("points the game sent after the update stay on top of the credit", async () => {
	const a = await give("76561198000000005", LIVE);
	await played("76561198000000005", "2026-12-17", { blu: 1200 });
	await UserChallengeModel.updateOne({ _id: a.play_time }, { progress: 3 });
	await creditSeasonPlayTime({ pack: PACK, until: "2026-12-18", write: true });
	expect(await progress(a.play_time)).toBe(23);
});

test("a bad day or a missing pack changes nothing", async () => {
	await expect(
		creditSeasonPlayTime({ pack: PACK, until: "18 Dec", write: true })
	).rejects.toThrow("YYYY-MM-DD");
	expect(
		await creditSeasonPlayTime({
			pack: { ...PACK, key: "smissmas-1999" },
			until: "2026-12-18",
			write: true,
		})
	).toMatchObject({ skipped: "no-pack" });
});

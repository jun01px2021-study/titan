// Career titles (#756): every rebirth and prestige title a player reached.
// Players from before the titles get theirs in a silent backfill of its own;
// one earned later comes with a notice, and a rerun changes nothing.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { REBIRTH_TITLES } from "@hype/contracts/career-titles";
import { rebirthRule } from "@hype/contracts/rebirth";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	LoadoutSlotModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	StoreItemModel,
} = await import("@hype/db");
await import("../../services");
const { xpForLevel } = await import("../core/level");
const { activeTitleKeys } = await import("./grants");
const { CAREER_TITLE_KEYS, CAREER_TITLE_MIN_XP } = await import(
	"./career-titles"
);
const {
	careerTitlesBackfilled,
	ROLE_TITLE_BACKFILL_ID,
	runRoleTitleSync,
	syncRoleTitlesOf,
} = await import("./role-sync");
const { makePlayer } = await import("./testing");

type Player = Awaited<ReturnType<typeof makePlayer>>;

const keysOf = async (player: Player) =>
	(await activeTitleKeys(player.userId)).sort();

const notices = (player: Player) =>
	NotificationModel.countDocuments({
		recipientId: player.userId,
		type: "title.granted",
	});

/** The role titles' backfill ran long before the career titles existed. */
const oldBackfillDone = () =>
	mongoose.connection
		.collection<{ _id: string; at: Date; changed: number }>("data_migrations")
		.insertOne({ _id: ROLE_TITLE_BACKFILL_ID, at: new Date(), changed: 0 });

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
});

describe("career titles", () => {
	test("the first rebirth title needs more XP than the first prestige", () => {
		let xp = 0;
		for (let n = 1; n <= (REBIRTH_TITLES[0]?.from ?? 0); n += 1) {
			xp += xpForLevel(rebirthRule(n).level);
		}
		expect(xp).toBeGreaterThan(CAREER_TITLE_MIN_XP);
	});

	test("earlier players get theirs silently, once, and none is put on", async () => {
		await oldBackfillDone();
		const below = await makePlayer({ score: xpForLevel(1200) });
		const bronze = await makePlayer({ score: xpForLevel(1201) });
		const phoenix = await makePlayer({
			rebirth: { at: new Date(), count: 12, spentXp: 1 },
			score: xpForLevel(2250),
		});
		const first = await runRoleTitleSync();
		expect(first).toMatchObject({ backfill: false, careerBackfill: true });
		expect(await careerTitlesBackfilled()).toBe(true);
		expect(await keysOf(below)).toEqual([]);
		expect(await keysOf(bronze)).toEqual(["prestige.1"]);
		expect(await keysOf(phoenix)).toEqual([
			"prestige.1",
			"prestige.2",
			"prestige.3",
			"rebirth.10",
		]);
		expect(await notices(phoenix)).toBe(0);
		expect(await LoadoutSlotModel.countDocuments({})).toBe(0);
		expect(await runRoleTitleSync()).toMatchObject({
			careerBackfill: false,
			granted: 0,
			revoked: 0,
		});
	});

	test("a title reached later comes with a notice", async () => {
		await runRoleTitleSync();
		const player = await makePlayer({ score: xpForLevel(1700) });
		await syncRoleTitlesOf(player.userId);
		expect(await keysOf(player)).toEqual(["prestige.1"]);
		await ProfileModel.updateOne(
			{ userId: player.userId },
			{ $set: { score: xpForLevel(1701) } }
		);
		expect(await runRoleTitleSync()).toMatchObject({ granted: 1, revoked: 0 });
		expect(await keysOf(player)).toEqual(["prestige.1", "prestige.2"]);
		expect(await notices(player)).toBe(2);
	});

	test("before their backfill the per-player sync leaves them alone", async () => {
		await oldBackfillDone();
		const player = await makePlayer({ score: xpForLevel(1201) });
		await syncRoleTitlesOf(player.userId);
		expect(await keysOf(player)).toEqual([]);
	});

	test("each has its item, named without the word rebirth", async () => {
		await runRoleTitleSync();
		const items = await StoreItemModel.find(
			{ titleKey: { $in: [...CAREER_TITLE_KEYS] } },
			{ name: 1, titleKey: 1 }
		).lean();
		expect(items).toHaveLength(CAREER_TITLE_KEYS.length);
		const names = new Map(items.map((i) => [i.titleKey, i.name]));
		expect(names.get("rebirth.10")).toBe("Title: Phoenix");
		expect(names.get("prestige.5")).toBe("Title: Diamond Veteran");
	});
});

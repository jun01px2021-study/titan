// The Maniac titles handed out (#779): nothing while they are off, a title
// for every mode, class and overall while on, taken back after the grace or a
// ban, and never a title staff gave. The ranking is in maniac-ranking.test.ts.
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
process.env.DISCORD_ROLE_RULES = "";

const {
	GamePlaytimeDayModel,
	mongoose,
	NotificationModel,
	StoreItemModel,
	TitleGrantModel,
} = await import("@hype/db");
const { MANIAC_DEFAULTS } = await import("@hype/contracts/maniac");
await import("../../services");
const { activeTitleKeys, ensureGrant, ensureTitleDefinition } = await import(
	"./grants"
);
const { MANIAC_SOURCE, maniacAdminView, runManiacTitles } = await import(
	"./maniac"
);
const { heldManiacTitles } = await import("./maniac-held");
const { saveManiacSettings } = await import("./maniac-settings");
const { addDays, dayStart, utcDayKey } = await import("./periods");
const t = await import("./testing");

type Player = Awaited<ReturnType<typeof t.makePlayer>>;

const NOW = new Date();
const YESTERDAY = addDays(utcDayKey(NOW), -1);
/** The daily run, `days` days after today's. */
const runIn = (days: number) =>
	runManiacTitles({ now: dayStart(addDays(utcDayKey(NOW), days)) });

const STAFF = { id: new mongoose.Types.ObjectId(), name: "admin" };
const switchTo = (numbers: Partial<typeof MANIAC_DEFAULTS>) =>
	saveManiacSettings(STAFF, {
		...MANIAC_DEFAULTS,
		...numbers,
		reason: "Testing the titles",
	});

const MVM = "leaderboard.maniac.mvm";
const SCOUT = "leaderboard.maniac.scout";
const TITAN = "leaderboard.maniac.titan";

/** `minutes` of MvM as Scout on one day. */
const play = (player: Player, minutes: number, day = YESTERDAY) =>
	GamePlaytimeDayModel.collection.insertOne({
		classes: { scout: minutes * 60 },
		day,
		expiresAt: new Date(NOW.getTime() + 40 * 86_400_000),
		modes: { mvm: minutes * 60 },
		steamId: player.steamId,
		total: minutes * 60,
		userId: player.userId,
	});

const everyonePlays = (players: readonly Player[], minutes = 60) =>
	Promise.all(players.map((player) => play(player, minutes)));

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
});

describe("runManiacTitles", () => {
	test("gives nothing until an admin switches it on", async () => {
		await everyonePlays(await t.makePlayers(3));
		expect(await runIn(0)).toEqual({
			enabled: false,
			failed: 0,
			granted: 0,
			revoked: 0,
		});
		expect(await TitleGrantModel.countDocuments()).toBe(0);
	});

	test("gives the mode, class and overall titles once", async () => {
		const players = await t.makePlayers(3);
		await everyonePlays(players);
		await switchTo({ enabled: true });
		expect(await runIn(0)).toMatchObject({ failed: 0, granted: 9, revoked: 0 });
		expect(await activeTitleKeys(players[0].userId)).toEqual([
			MVM,
			SCOUT,
			TITAN,
		]);
		expect(await runIn(0)).toMatchObject({ granted: 0, revoked: 0 });
		expect(
			await NotificationModel.countDocuments({
				recipientId: players[0].userId,
				type: "title.granted",
			})
		).toBe(3);
		// Without the Discord roles nobody is told to link (maniac-link.test.ts).
		expect(
			await NotificationModel.countDocuments({ type: "title.maniac_discord" })
		).toBe(0);
		// Only titles somebody won have an item.
		expect(
			await StoreItemModel.countDocuments({
				titleKey: { $regex: "^leaderboard\\.maniac\\." },
			})
		).toBe(3);

		const held = await heldManiacTitles([players[0].userId]);
		expect(held.get(players[0].id)?.map((title) => title.name)).toEqual([
			"Titan Maniac",
			"MvM Maniac",
			"Scout Maniac",
		]);
	});

	test("gives nothing when fewer than three players qualify", async () => {
		const [one, two, short] = await t.makePlayers(3);
		await everyonePlays([one, two]);
		await play(short, 19);
		await switchTo({ enabled: true });
		expect(await runIn(0)).toMatchObject({ failed: 0, granted: 0 });
	});

	test("takes a title back when the grace is over", async () => {
		const players = await t.makePlayers(3);
		await everyonePlays(players);
		await switchTo({ enabled: true, graceDays: 2, windowDays: 1 });
		expect(await runIn(0)).toMatchObject({ granted: 9 });
		expect(await runIn(1)).toMatchObject({ granted: 0, revoked: 0 });
		expect(await runIn(2)).toMatchObject({ granted: 0, revoked: 0 });
		expect(await runIn(3)).toMatchObject({ granted: 0, revoked: 9 });
		expect(await activeTitleKeys(players[0].userId)).toEqual([]);
	});

	test("switched off, players keep what they have", async () => {
		const players = await t.makePlayers(3);
		await everyonePlays(players);
		await switchTo({ enabled: true, graceDays: 0, windowDays: 1 });
		await runIn(0);
		await switchTo({ enabled: false, graceDays: 0, windowDays: 1 });
		expect(await runIn(5)).toMatchObject({ enabled: false, revoked: 0 });
		expect(await activeTitleKeys(players[0].userId)).toHaveLength(3);
	});

	test("banned players are left out and lose theirs", async () => {
		const players = await t.makePlayers(5);
		const [inGame, onSite, later] = players;
		await everyonePlays(players);
		await t.banBySteam(inGame);
		await t.banOnSite(onSite);
		await switchTo({ enabled: true, minHolders: 2 });
		expect(await runIn(0)).toMatchObject({ failed: 0, granted: 9 });
		expect(await activeTitleKeys(inGame.userId)).toEqual([]);
		expect(await activeTitleKeys(onSite.userId)).toEqual([]);

		await t.banBySteam(later);
		expect(await runIn(0)).toMatchObject({ granted: 0, revoked: 3 });
		expect(await activeTitleKeys(later.userId)).toEqual([]);
	});

	test("a title staff gave stays, and is not given twice", async () => {
		const [idle, ...active] = await t.makePlayers(4);
		await ensureTitleDefinition({
			color: "FF6A3D",
			key: MVM,
			text: "MvM Maniac",
		});
		for (const player of [idle, active[0]]) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction at a time
			await ensureGrant({ key: MVM, source: "staff", userId: player.userId });
		}
		await everyonePlays(active);
		await switchTo({ enabled: true });
		expect(await runIn(0)).toMatchObject({ granted: 8, revoked: 0 });
		expect(await activeTitleKeys(idle.userId)).toEqual([MVM]);
		expect(
			await TitleGrantModel.countDocuments({ key: MVM, source: MANIAC_SOURCE })
		).toBe(2);
	});
});

test("the staff view shows what the numbers would give", async () => {
	const [first, second, third, short] = await t.makePlayers(4);
	await Promise.all([
		play(first, 60),
		play(second, 50),
		play(third, 40),
		play(short, 10),
		play(short, 5, addDays(YESTERDAY, -1)),
	]);
	const view = await maniacAdminView(NOW);
	expect(view).toMatchObject({
		minimumMinutes: 40,
		recordedDays: 2,
		settings: MANIAC_DEFAULTS,
		updatedAt: null,
	});
	expect(view.titles.map((title) => title.id)).toEqual([
		"titan",
		"mvm",
		"scout",
	]);
	expect(view.titles[1]).toEqual({
		given: true,
		holders: 0,
		id: "mvm",
		kind: "mode",
		lowestMinutes: 40,
		name: "MvM Maniac",
		qualified: 3,
	});
});

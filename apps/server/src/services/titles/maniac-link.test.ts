// "Link your Discord to get the role" (#779): on the player's own profile
// while a Maniac title waits for the link, and one notification, which
// `!inbox` shows in game, with the first title. The Discord roles are set up
// here; maniac.test.ts has them off.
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
process.env.DISCORD_ROLE_RULES = "plus=900000000000000021";

const {
	AccountModel,
	GamePlaytimeDayModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	TitleGrantModel,
} = await import("@hype/db");
const { MANIAC_DEFAULTS } = await import("@hype/contracts/maniac");
await import("../../services");
const { runManiacTitles } = await import("./maniac");
const { saveManiacSettings } = await import("./maniac-settings");
const { playerTitles } = await import("./page");
const { addDays, dayStart, utcDayKey } = await import("./periods");
const t = await import("./testing");

type Player = Awaited<ReturnType<typeof t.makePlayer>>;

const TODAY = utcDayKey(new Date());
const run = (days = 0) =>
	runManiacTitles({ now: dayStart(addDays(TODAY, days)) });

const switchTitles = (enabled: boolean) =>
	saveManiacSettings(
		{ id: new mongoose.Types.ObjectId(), name: "admin" },
		{
			...MANIAC_DEFAULTS,
			enabled,
			graceDays: 0,
			reason: "Testing the hint",
			windowDays: 1,
		}
	);

/** An hour of MvM as Scout the day before `days` days from now. */
const play = (player: Player, days = 0) =>
	GamePlaytimeDayModel.collection.insertOne({
		classes: { scout: 3600 },
		day: addDays(TODAY, days - 1),
		expiresAt: new Date(Date.now() + 40 * 86_400_000),
		modes: { mvm: 3600 },
		steamId: player.steamId,
		total: 3600,
		userId: player.userId,
	});

const link = (player: Player) =>
	AccountModel.create({
		accountId: `1${player.steamId}`,
		providerId: "discord",
		userId: player.userId,
	});

/** The hint on `player`'s profile, as `viewer` gets it. */
const hint = async (player: Player, viewer: Player | null) =>
	(
		await playerTitles(
			player.steamId,
			() => true,
			new Date(),
			viewer?.id ?? null
		)
	)?.linkDiscord;

const told = (player: Player) =>
	NotificationModel.find({
		recipientId: player.userId,
		type: "title.maniac_discord",
	}).lean();

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
});

describe("the hint on the profile", () => {
	test("only for the player, while a title waits for the link", async () => {
		const [player, other] = await t.makePlayers(2);
		await switchTitles(true);
		expect(await hint(player, player)).toBeUndefined();
		await TitleGrantModel.create({
			grantedAt: new Date(),
			key: "leaderboard.maniac.scout",
			source: "titles-maniac",
			userId: player.userId,
		});
		expect(await hint(player, player)).toBe(true);
		// Whether somebody linked Discord is nobody else's business.
		expect(await hint(player, other)).toBeUndefined();
		expect(await hint(player, null)).toBeUndefined();

		await switchTitles(false);
		expect(await hint(player, player)).toBeUndefined();
		await switchTitles(true);
		await link(player);
		expect(await hint(player, player)).toBeUndefined();
	});

	test("not with a private profile, which gets no role", async () => {
		const player = await t.makePlayer({ settings: { privateProfile: true } });
		await switchTitles(true);
		await TitleGrantModel.create({
			grantedAt: new Date(),
			key: "leaderboard.maniac.scout",
			source: "titles-maniac",
			userId: player.userId,
		});
		expect(await hint(player, player)).toBeUndefined();
	});
});

describe("the notification", () => {
	test("comes once, with the first of three titles", async () => {
		const [unlinked, linked, hidden] = await t.makePlayers(3);
		await link(linked);
		await ProfileModel.updateOne(
			{ userId: hidden.userId },
			{ $set: { "settings.privateProfile": true } }
		);
		const players = [unlinked, linked, hidden];
		await Promise.all(players.map((player) => play(player)));
		expect(await run()).toMatchObject({ enabled: false });
		expect(await told(unlinked)).toEqual([]);

		await switchTitles(true);
		expect(await run()).toMatchObject({ failed: 0, granted: 9 });
		const [note, ...others] = await told(unlinked);
		expect(others).toEqual([]);
		expect(note).toMatchObject({
			category: "activity",
			payload: { href: "/settings/connections" },
			title: "Get your Maniac role",
		});
		expect(note?.message).toContain("/sharing state:On");
		expect(await told(linked)).toEqual([]);
		expect(await told(hidden)).toEqual([]);

		// Lost and won back: not told again, also with the first one deleted.
		await NotificationModel.deleteMany({});
		expect(await run(5)).toMatchObject({ revoked: 9 });
		await Promise.all(players.map((player) => play(player, 5)));
		expect(await run(5)).toMatchObject({ granted: 9 });
		expect(await told(unlinked)).toEqual([]);
	});
});

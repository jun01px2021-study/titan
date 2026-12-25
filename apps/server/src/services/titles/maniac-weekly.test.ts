// The weekly Discord post of the new Maniacs (#779): off as it ships, one post
// a week, nobody pinged, and only players who may be shown in Discord named.
// Nothing reaches Discord: every request is a fake.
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

const { AccountModel, DiscordFeedPostModel, mongoose, TitleGrantModel } =
	await import("@hype/db");
const { MANIAC_DEFAULTS } = await import("@hype/contracts/maniac");
await import("../../services");
const { postWeeklyManiacs } = await import("./maniac-weekly");
const { saveManiacSettings } = await import("./maniac-settings");
const { addDays, dayStart, weekStartKey } = await import("./periods");
const t = await import("./testing");

type Player = Awaited<ReturnType<typeof t.makePlayer>>;

const HOUR = 60 * 60_000;
/** Of this week: the database drops a feed post after 90 days. */
const MONDAY = weekStartKey(new Date());
/** 17:00 UTC, `days` days after Monday. */
const at = (days: number) =>
	new Date(dayStart(addDays(MONDAY, days)).getTime() + 17 * HOUR);

let posts: { allowed_mentions: unknown; embeds: { description: string }[] }[] =
	[];
const run = (days = 0) =>
	postWeeklyManiacs(at(days), {
		fetchImpl: (_url, init) => {
			posts.push(JSON.parse(String(init.body)));
			return Promise.resolve(Response.json({ id: "42" }));
		},
		webhook: "https://discord.com/api/webhooks/1/test",
	});

const switchTitles = (enabled: boolean) =>
	saveManiacSettings(
		{ id: new mongoose.Types.ObjectId(), name: "admin" },
		{ ...MANIAC_DEFAULTS, enabled, reason: "Testing the post" }
	);

const link = (player: Player, shareRank = true) =>
	AccountModel.create({
		accountId: `1${player.steamId}`,
		providerId: "discord",
		shareRank,
		userId: player.userId,
	});

/** A title won `days` days after this Monday (-7: last week's Monday). */
const won = (
	player: Player,
	title: string,
	days = -3,
	more: Record<string, unknown> = {}
) =>
	TitleGrantModel.create({
		grantedAt: at(days),
		key: `leaderboard.maniac.${title}`,
		source: "titles-maniac",
		userId: player.userId,
		...more,
	});

/** A linked, sharing player with this name. */
async function sharer(name: string, profile: Record<string, unknown> = {}) {
	const player = await t.makePlayer({ name, ...profile });
	await link(player);
	return player;
}

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
	posts = [];
});

afterAll(async () => {
	await clearTestDatabase();
});

describe("postWeeklyManiacs", () => {
	test("posts nothing while the titles are off, as they ship", async () => {
		await won(await sharer("Ann"), "scout");
		expect(await run()).toEqual({ players: 0, post: "off" });
		expect(posts).toEqual([]);
		expect(await DiscordFeedPostModel.countDocuments()).toBe(0);
	});

	test("one post with last week's new Maniacs, and no pings", async () => {
		await switchTitles(true);
		const ann = await sharer("Ann");
		const bob = await sharer("Bob_*@everyone*");
		await won(ann, "scout", -7);
		await won(ann, "mvm");
		await won(bob, "scout", -1);
		// This week's, last month's, one lost again and one staff gave.
		await won(ann, "medic", 0);
		await won(ann, "spy", -30);
		await won(bob, "pyro", -3, { removedAt: at(-1) });
		await won(bob, "heavy", -3, { source: "staff" });

		expect(await run()).toEqual({ players: 2, post: "sent" });
		expect(posts).toHaveLength(1);
		expect(posts[0]?.allowed_mentions).toEqual({ parse: [] });
		const text = posts[0]?.embeds[0]?.description ?? "";
		expect(text.split("\n").slice(0, 3)).toEqual([
			"**MvM Maniac:** Ann",
			"**Scout Maniac:** Ann, Bob\\_\\*@everyone\\*",
			"",
		]);

		expect(await run()).toMatchObject({ post: "duplicate" });
		expect(await run(1)).toMatchObject({ post: "duplicate" });
		expect(posts).toHaveLength(1);
	});

	test("never names a player who may not be shown in Discord", async () => {
		await switchTitles(true);
		const unlinked = await t.makePlayer({ name: "Unlinked" });
		const quiet = await t.makePlayer({ name: "Quiet" });
		await link(quiet, false);
		const hidden = await sharer("Hidden", {
			settings: { privateProfile: true },
		});
		const banned = await sharer("Banned");
		await t.banBySteam(banned);
		const players = [unlinked, quiet, hidden, banned];
		await Promise.all(players.map((player) => won(player, "scout")));
		expect(await run()).toEqual({ players: 0, post: "none" });
		expect(posts).toEqual([]);

		await won(await sharer("Ann"), "scout");
		expect(await run()).toEqual({ players: 1, post: "sent" });
		expect(posts[0]?.embeds[0]?.description).toStartWith(
			"**Scout Maniac:** Ann\n"
		);
	});

	test("a missed Monday is made up for on Tuesday, not later", async () => {
		await switchTitles(true);
		await won(await sharer("Ann"), "scout");
		expect(await run(2)).toEqual({ players: 0, post: "none" });
		expect(await run(1)).toEqual({ players: 1, post: "sent" });
	});

	test("a long list says how many more there are", async () => {
		await switchTitles(true);
		for (let i = 1; i <= 12; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: in order, so the names are in order
			await won(await sharer(`P${i}`), "scout");
		}
		expect(await run()).toEqual({ players: 12, post: "sent" });
		expect(posts[0]?.embeds[0]?.description).toContain("P10 and 2 more\n");
	});
});

// From the season freeze to the medals (#769, #753): the final places and
// levels give each player the right medals, once. Covers the whole path: the
// rollover (standings, badges, paid places), the change stream routes of the
// badge and reward rows, and the medal sync with its news.
import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	InventoryItemModel,
	MedalGrantModel,
	type mongoose,
	NotificationModel,
	PostModel,
	SeasonBadgeModel,
	SeasonModel,
	SeasonPlayerModel,
	SeasonRewardModel,
	StoreItemModel,
	UserModel,
} from "@hype/db";
import { xpForLevel } from "@hype/game-contract";

import { medalRoutes } from "../../../jobs/stream/medal-routes";
import type { ChangeEvent } from "../../../lib/change-stream";
import { syncMedalItems } from "../../medals/items";
import {
	medalSyncsSettled,
	startMedalSync,
	stopMedalSync,
} from "../../medals/sync-soon";
import { FREEZE_GRACE_MS, freezeSeason, runSeasonRollover } from "./freeze";
import { paySeasonRewards } from "./rewards";
import { ensureSeasons } from "./seasons";
import {
	DEC_2026,
	give,
	makePlayer,
	NOV_2026,
	S1_END,
	setupSeasonsDatabase,
} from "./seasons.fixtures";

setupSeasonsDatabase();

const FREEZE_S1 = new Date(S1_END.getTime() + FREEZE_GRACE_MS);
/** A Season 2 of one month ends on 1 January 2027, 00:00 UTC. */
const FREEZE_S2 = new Date(
	new Date("2027-01-01T00:00:00Z").getTime() + FREEZE_GRACE_MS
);
const CHESTS = [
	{ legacyId: 2518, name: "Legendary Chest", quality: "legendary" },
	{ legacyId: 2517, name: "Epic Chest", quality: "epic" },
	{ legacyId: 2516, name: "Rare Chest", quality: "rare" },
	{ legacyId: 2515, name: "Uncommon Chest", quality: "uncommon" },
];

interface Player {
	steamId: string;
	userId: mongoose.Types.ObjectId;
}

/** A player with an account (makePlayer only writes the profile). */
async function account(user: Record<string, unknown> = {}): Promise<Player> {
	const p = await makePlayer();
	await UserModel.create({
		_id: p.userId,
		email: `${p.steamId}@steam.invalid`,
		name: `user-${p.steamId}`,
		steamId: p.steamId,
		...user,
	});
	return p;
}

const SEASON_MEDAL = /^season-/;

/** The season medals a player was given, in name order. */
async function seasonMedals(p: Player): Promise<string[]> {
	const rows = await MedalGrantModel.find({
		medal: SEASON_MEDAL,
		userId: p.userId,
	}).lean<{ medal: string }[]>();
	return rows.map((row) => row.medal).sort();
}

/** Copies of season medals in the player's inventory. */
async function seasonCopies(p: Player): Promise<number> {
	const items = (await StoreItemModel.distinct("_id", {
		medalKey: SEASON_MEDAL,
	})) as mongoose.Types.ObjectId[];
	return await InventoryItemModel.countDocuments({
		itemId: { $in: items },
		userId: p.userId,
	});
}

/** The medals of each "you earned a medal" notification of a player. */
async function notes(p: Player): Promise<string[][]> {
	const rows = await NotificationModel.find({
		recipientId: p.userId,
		type: "medal.earned",
	})
		.sort({ _id: 1 })
		.lean<{ payload?: { medals?: string[] } }[]>();
	return rows.map((row) => row.payload?.medals ?? []);
}

/** The rim medals of a best season level. */
const RIMS = [
	["season-plain-0", 1],
	["season-bronze-0", 5],
	["season-silver-0", 15],
	["season-gold-0", 30],
	["season-spectrum-0", 50],
] as const;
const rims = (level: number): string[] =>
	RIMS.filter(([, from]) => level >= from).map(([id]) => id);

beforeAll(async () => {
	await Promise.all(
		[SeasonRewardModel, UserModel, InventoryItemModel, MedalGrantModel].map(
			(m) => m.init()
		)
	);
});

beforeEach(async () => {
	await Promise.all([
		UserModel.deleteMany({}),
		StoreItemModel.deleteMany({}),
		InventoryItemModel.deleteMany({}),
		MedalGrantModel.deleteMany({}),
		NotificationModel.deleteMany({}),
		PostModel.deleteMany({}),
	]);
	await StoreItemModel.create(CHESTS.map((c) => ({ ...c, type: "chest" })));
});

afterEach(async () => {
	stopMedalSync();
	await medalSyncsSettled();
});

/** What each final place of a full season must give: level, badge, metal. */
interface PlaceMedals {
	/** The kinds of the season badges. */
	end: string[];
	level: number;
	metal?: string;
}
const PLACES: Record<number, PlaceMedals> = {
	1: { end: ["top1", "level50"], level: 50, metal: "australium" },
	2: { end: ["top10", "level30"], level: 49, metal: "gold" },
	3: { end: ["top10", "level30"], level: 30, metal: "gold" },
	4: { end: ["top10", "level15"], level: 29, metal: "silver" },
	10: { end: ["top10", "level15"], level: 15, metal: "silver" },
	11: { end: ["top100", "level5"], level: 14, metal: "bronze" },
	25: { end: ["top100", "level5"], level: 14, metal: "bronze" },
	26: { end: ["top100", "level5"], level: 5, metal: "steel" },
	50: { end: ["top100", "level5"], level: 5, metal: "steel" },
	51: { end: ["top100"], level: 4, metal: "tin" },
	100: { end: ["top100"], level: 4, metal: "tin" },
	101: { end: [], level: 4 },
};
const PLACE_KEYS = Object.keys(PLACES).map(Number);

/** The level of a place: that of the next place in the table. */
const levelOf = (place: number): number =>
	PLACES[PLACE_KEYS.find((key) => key >= place) ?? 101]?.level ?? 1;

const expectedAt = (place: number): string[] => {
	const at = PLACES[place];
	return at
		? [
				...rims(at.level),
				...at.end.map((kind) => `season-end-${kind}`),
				...(at.metal ? [`season-rank-${at.metal}`] : []),
			].sort()
		: [];
};

describe("the medals of a finished season", () => {
	test("every place and level gives its own medals, once", async () => {
		await ensureSeasons(NOV_2026);
		const players = await Promise.all(
			Array.from({ length: 101 }, () => account())
		);
		await SeasonPlayerModel.insertMany(
			players.map((p, i) => ({
				...p,
				season: 1,
				// Inside the level, and less for every further place.
				xp: xpForLevel(levelOf(i + 1)) + 200 - i,
			}))
		);

		const run = await runSeasonRollover(FREEZE_S1);
		expect(run.paid).toEqual([{ paid: 100, season: 1, skipped: 0 }]);
		const checked = PLACE_KEYS.flatMap((place) => {
			const player = players[place - 1];
			return player ? [{ place, player }] : [];
		});
		const syncAll = async () => {
			let granted = 0;
			for (const { player } of checked) {
				// biome-ignore lint/performance/noAwaitInLoops: one player at a time, like the server
				granted += (await syncMedalItems(player.userId)).granted;
			}
			return granted;
		};
		await syncAll();
		const given = await Promise.all(
			checked.map(async ({ place, player }) => [
				place,
				await seasonMedals(player),
			])
		);
		expect(given).toEqual(
			PLACE_KEYS.map((place) => [place, expectedAt(place)])
		);

		// Again: the job, a run that lost its "paid" mark, and two syncs at once.
		await runSeasonRollover(new Date(FREEZE_S1.getTime() + 300_000));
		await SeasonModel.updateOne(
			{ number: 1 },
			{ $unset: { rewardsPaidAt: 1 } }
		);
		await runSeasonRollover(new Date(FREEZE_S1.getTime() + 600_000));
		expect(await Promise.all([syncAll(), syncAll()])).toEqual([0, 0]);
		const copies = await Promise.all(
			checked.map(({ player }) => seasonCopies(player))
		);
		expect(copies).toEqual(PLACE_KEYS.map((place) => expectedAt(place).length));
	}, 120_000);

	test("players who share a place get the same medals", async () => {
		const [a, b, c] = [await account(), await account(), await account()];
		await give(a, xpForLevel(5));
		await give(b, xpForLevel(5));
		await give(c, 1000);
		await runSeasonRollover(FREEZE_S1);
		for (const p of [a, b, c]) {
			// biome-ignore lint/performance/noAwaitInLoops: one player at a time
			await syncMedalItems(p.userId);
		}
		const first = [
			...rims(5),
			"season-end-top1",
			"season-end-level5",
			"season-rank-australium",
		].sort();
		expect(await seasonMedals(a)).toEqual(first);
		expect(await seasonMedals(b)).toEqual(first);
		// Two players at #1: the next one is third.
		expect(await seasonMedals(c)).toEqual(
			[...rims(2), "season-end-top10", "season-rank-gold"].sort()
		);
	});

	test("a place that is not paid gives no rank medal", async () => {
		const excluded = await account({ seasonExcluded: true });
		const banned = await account({ banned: true });
		const fine = await account();
		await give(excluded, 9000);
		await give(banned, 8000);
		await give(fine, 1000);
		await runSeasonRollover(FREEZE_S1);
		for (const p of [excluded, banned, fine]) {
			// biome-ignore lint/performance/noAwaitInLoops: one player at a time
			await syncMedalItems(p.userId);
		}
		const [left, out, paid] = [
			await seasonMedals(excluded),
			await seasonMedals(banned),
			await seasonMedals(fine),
		];
		// Left out by staff: no place at all, only the level of the season.
		expect(left.filter((id) => id.startsWith("season-end-"))).toEqual([
			"season-end-level5",
		]);
		expect(left.some((id) => id.startsWith("season-rank-"))).toBe(false);
		// Banned: keeps the place on the board, without the paid rank.
		expect(out).toContain("season-end-top1");
		expect(out.some((id) => id.startsWith("season-rank-"))).toBe(false);
		// The next player is second behind the banned one, not third.
		expect(paid).toContain("season-end-top10");
		expect(paid).toContain("season-rank-gold");
	});
});

describe("the freeze through the change stream", () => {
	const inserted = (id: unknown): ChangeEvent => ({
		_id: { test: 1 },
		documentKey: { _id: id },
		operationType: "insert",
	});

	/** Hand the rows of a collection to its medal route, as the stream does. */
	async function stream(
		model: typeof SeasonBadgeModel | typeof SeasonRewardModel,
		ids: readonly unknown[]
	): Promise<void> {
		const name = `medals:${model.collection.collectionName}`;
		const route = (await medalRoutes()).find((r) => r.name === name);
		if (!route) {
			throw new Error(`no route ${name}`);
		}
		await route.onChanges(ids.map(inserted));
		await medalSyncsSettled();
	}

	test("each medal is given and told once, also when a change is sent again", async () => {
		const p = await account();
		await give(p, xpForLevel(5));
		// The medals of the running season, held before it ends.
		await syncMedalItems(p.userId);
		expect(await seasonMedals(p)).toEqual(rims(5).sort());
		expect(await notes(p)).toEqual([]);

		startMedalSync();
		await freezeSeason(1, { now: FREEZE_S1 });
		const badges = await SeasonBadgeModel.distinct("_id", {});
		await stream(SeasonBadgeModel, badges);
		await paySeasonRewards(1, { now: FREEZE_S1 });
		const rewards = await SeasonRewardModel.distinct("_id", {});
		await stream(SeasonRewardModel, rewards);

		const told = [
			["season-end-top1", "season-end-level5"],
			["season-rank-australium"],
		];
		expect(await notes(p)).toEqual(told);

		await stream(SeasonBadgeModel, badges);
		await stream(SeasonRewardModel, rewards);
		await runSeasonRollover(FREEZE_S1);
		await medalSyncsSettled();
		expect(await notes(p)).toEqual(told);
		expect(await seasonMedals(p)).toEqual([...rims(5), ...told.flat()].sort());
		expect(await seasonCopies(p)).toBe(rims(5).length + 3);
		// One feed entry tells all three.
		const posts = await PostModel.find({
			authorId: p.userId,
			kind: "medal_earned",
		}).lean<{ payload?: unknown }[]>();
		expect(posts).toHaveLength(1);
		expect(posts[0]?.payload).toMatchObject({ total: 3 });
	});
});

describe("the calendar", () => {
	test("a season staff moved to a later end gives nothing before it", async () => {
		const p = await account();
		await give(p, xpForLevel(5));
		const endsAt = new Date("2027-02-28T15:59:00Z");
		await SeasonModel.updateOne({ number: 1 }, { $set: { endsAt } });

		// 1 January, 00:10 UTC: the season still runs.
		const early = await runSeasonRollover(FREEZE_S2);
		expect(early.frozen).toEqual([]);
		await syncMedalItems(p.userId);
		expect(await seasonMedals(p)).toEqual(rims(5).sort());

		await runSeasonRollover(new Date(endsAt.getTime() + FREEZE_GRACE_MS));
		await syncMedalItems(p.userId);
		await syncMedalItems(p.userId);
		const ended = [
			"season-end-top1",
			"season-end-level5",
			"season-rank-australium",
		];
		expect(await seasonMedals(p)).toEqual([...rims(5), ...ended].sort());
		expect(await seasonCopies(p)).toBe(rims(5).length + ended.length);
		expect(await notes(p)).toEqual([ended]);
	});

	test("the same place in the next season gives no second copy", async () => {
		const [a, b] = [await account(), await account()];
		await give(a, 3000);
		await give(b, 2000);
		await runSeasonRollover(FREEZE_S1);
		await syncMedalItems(a.userId);
		await syncMedalItems(b.userId);
		const before = await seasonMedals(a);
		expect(before).toContain("season-rank-australium");

		// Season 2: the same winner again, and a third player in second place.
		const c = await account();
		await give(a, 3000, DEC_2026);
		await give(c, 2500, DEC_2026);
		await give(b, 2000, DEC_2026);
		const run = await runSeasonRollover(FREEZE_S2);
		expect(run.frozen.map((s) => s.season)).toEqual([2]);
		expect(run.paid).toEqual([{ paid: 3, season: 2, skipped: 0 }]);
		for (const p of [a, b, c]) {
			// biome-ignore lint/performance/noAwaitInLoops: one player at a time
			await syncMedalItems(p.userId);
		}
		expect(await seasonMedals(a)).toEqual(before);
		expect(await seasonCopies(a)).toBe(before.length);
		// Second, then third: gold covers both, so still one gold medal.
		const second = await seasonMedals(b);
		expect(second.filter((id) => id === "season-rank-gold")).toHaveLength(1);
		expect(await seasonCopies(b)).toBe(second.length);
		expect(await notes(a)).toEqual([]);
		expect(await notes(b)).toEqual([]);
		expect(await seasonMedals(c)).toEqual(
			[...rims(2), "season-end-top10", "season-rank-gold"].sort()
		);
	});
});

// The past holders of a leaderboard title become the owners of its one item
// (#843): the plan writes nothing, the write rebuilds every holder with dates,
// a second run changes nothing, and the next change of hands goes on with it.
import { describe, expect, test } from "bun:test";
import { TITLE_SLOT_ID } from "@hype/contracts/player-titles";
import {
	DailyTitleModel,
	InventoryItemModel,
	ItemHistoryModel,
	LoadoutSlotModel,
	mongoose,
	TitleGrantModel,
} from "@hype/db";

import {
	entriesOf,
	lastAgrees,
	makePlayer,
	type Player,
	setupHistoryDb,
} from "../inventory/history-test-helpers";
import { getItemHistory } from "../inventory/history-views";
import { setFavourite } from "../inventory/items";
import { equipItem } from "../inventory/loadout";
import { runBoardTitleSync } from "./board-items";
import { backfillTitleHistory } from "./history-backfill";
import { titleSpans } from "./history-spans";
import { addDays, dayPeriod } from "./periods";

setupHistoryDb();

const GIFT = "leaderboard.daily.gift-giver";
/** Long past, so the entries of the test itself come after it. */
const D0 = "2026-11-02";

const start = (offset: number) => dayPeriod(addDays(D0, offset)).start;
const noon = (offset: number) =>
	new Date(start(offset).getTime() + 12 * 3_600_000);

/** The award of one day; no player = the title rests. */
function award(offset: number, player?: Player) {
	const period = dayPeriod(addDays(D0, offset));
	return DailyTitleModel.collection.insertOne({
		awardedAt: period.start,
		boostPct: 0,
		day: addDays(D0, offset),
		endsAt: period.end,
		period: "day",
		startsAt: period.start,
		titleId: "gift-giver",
		value: player ? 5 : 0,
		...(player ? { steamId: player.steamId, userId: player.userId } : {}),
	});
}

const lineOf = async (apply: boolean, now: Date) => {
	const report = await backfillTitleHistory(apply, now);
	expect(report.counts.failed).toBe(0);
	const line = report.titles.find((title) => title.key === GIFT);
	if (!line) {
		throw new Error("the title is not in the report");
	}
	return line;
};

/** Everything the backfill writes. */
const stored = async () => ({
	entries: await ItemHistoryModel.find({}).sort({ _id: 1 }).lean(),
	grants: await TitleGrantModel.find({}).sort({ _id: 1 }).lean(),
	markers: await mongoose.connection
		.collection("data_migrations")
		.find({})
		.sort({ _id: 1 })
		.toArray(),
	rows: await InventoryItemModel.find({}).sort({ _id: 1 }).lean(),
});

const copyOf = async (player: Player) => {
	const row = await InventoryItemModel.findOne({
		userId: player.userId,
	}).lean();
	if (!row?.serial) {
		throw new Error(`${player.name} has no title item`);
	}
	return { favourite: row.favourite, id: String(row._id), serial: row.serial };
};

const ownersOf = async (serial: number) =>
	(await getItemHistory(serial, null, { limit: 50 }))?.owners.map((o) => [
		o.player?.name,
		o.how,
		o.from,
		o.until,
	]);

const iso = (offset: number) => start(offset).toISOString();

/** Ann, Bob twice in a row, a rest, Bob again, Ann today (day 5). */
async function season() {
	const ann = await makePlayer("ann");
	const bob = await makePlayer("bob");
	await award(0, ann);
	await award(1, bob);
	await award(2, bob);
	await award(3);
	await award(4, bob);
	await award(5, ann);
	await runBoardTitleSync({ now: noon(5) });
	return { ann, bob };
}

const SEASON_OWNERS = [
	["ann", "title", iso(5), null],
	["bob", "title", iso(4), iso(5)],
	["bob", "title", iso(1), iso(3)],
	["ann", "created", iso(0), iso(1)],
];

describe("titleSpans", () => {
	const row = (offset: number, userId?: mongoose.Types.ObjectId) => ({
		_id: new mongoose.Types.ObjectId(),
		endsAt: start(offset + 1),
		startsAt: start(offset),
		...(userId ? { userId } : {}),
	});

	test("staff took it away: until then; at once: no owner", () => {
		const [a, b] = [
			new mongoose.Types.ObjectId(),
			new mongoose.Types.ObjectId(),
		];
		const spans = titleSpans(
			[
				{ ...row(0, a), revokedAt: noon(0) },
				{ ...row(1, b), revokedAt: start(1) },
			],
			null,
			noon(1)
		);
		expect(spans.map((s) => [s.userId, s.from, s.to])).toEqual([
			[String(a), start(0), noon(0)],
		]);
	});

	test("today's holder keeps it past midnight, until the next award", () => {
		const a = new mongoose.Types.ObjectId();
		const spans = titleSpans([row(0, a), row(1, a)], String(a), start(2));
		expect(spans.map((s) => [s.from, s.to])).toEqual([[start(0), null]]);
	});
});

describe("the backfill", () => {
	test("the plan only counts", async () => {
		await season();
		const before = await stored();
		expect(await lineOf(false, noon(5))).toMatchObject({
			entries: 0,
			owners: 2,
			spans: 4,
			status: "write",
		});
		expect(await stored()).toEqual(before);
	});

	test("every past holder is an owner; a second run gives the same rows", async () => {
		const { ann } = await season();
		const old = await copyOf(ann);
		await equipItem(ann, old.id, 0, TITLE_SLOT_ID);
		await setFavourite(ann, old.id, true);

		const line = await lineOf(true, noon(5));
		expect(line).toMatchObject({ owners: 2, spans: 4, status: "write" });
		const now = await copyOf(ann);
		expect(now.serial).not.toBe(old.serial);
		expect(await ownersOf(now.serial)).toEqual(SEASON_OWNERS);
		expect(await lastAgrees(now.serial)).toBe(true);
		// Every written entry is counted, the end of the old serial included.
		expect(line.entries).toBe((await entriesOf(now.serial)).length + 1);

		// The same row, still a favourite and still worn.
		expect(now).toMatchObject({ favourite: true, id: old.id });
		expect(
			await LoadoutSlotModel.countDocuments({
				slot: TITLE_SLOT_ID,
				userId: ann.userId,
			})
		).toBe(1);
		// The old page ends and stays.
		const oldPage = await getItemHistory(old.serial, null, { limit: 20 });
		expect(oldPage?.state.kind).toBe("revoked");
		const grants = await TitleGrantModel.find({ key: GIFT }).lean();
		expect(grants.map((grant) => grant.serial)).toEqual([now.serial]);

		const after = await stored();
		expect(await lineOf(true, noon(5))).toMatchObject({
			entries: 0,
			status: "done",
		});
		expect(await stored()).toEqual(after);
	});

	test("the next holder gets the same item", async () => {
		const { ann, bob } = await season();
		await lineOf(true, noon(5));
		const { id, serial } = await copyOf(ann);
		await award(6, bob);
		await runBoardTitleSync({ now: noon(6) });
		expect(await copyOf(bob)).toMatchObject({ id, serial });
		const owners = await ownersOf(serial);
		expect(owners).toHaveLength(5);
		expect(owners?.[0]?.slice(0, 2)).toEqual(["bob", "title"]);
		expect(owners?.slice(2)).toEqual(SEASON_OWNERS.slice(1));
	});

	test("a title that rests has its owners, and its next holder gets that item", async () => {
		const ann = await makePlayer("ann");
		const bob = await makePlayer("bob");
		await award(0, ann);
		await award(1);
		await runBoardTitleSync({ now: noon(1) });
		expect(await lineOf(true, noon(1))).toMatchObject({ status: "write" });
		const [grant] = await TitleGrantModel.find({ key: GIFT }).lean();
		const serial = grant?.serial ?? 0;
		expect(await ownersOf(serial)).toEqual([
			["ann", "created", iso(0), iso(1)],
		]);

		await award(2, bob);
		await runBoardTitleSync({ now: noon(2) });
		expect((await copyOf(bob)).serial).toBe(serial);
	});

	test("it waits while the item is not with today's holder", async () => {
		const ann = await makePlayer("ann");
		const bob = await makePlayer("bob");
		await award(0, ann);
		await runBoardTitleSync({ now: noon(0) });
		await award(1, bob);
		const before = await ItemHistoryModel.countDocuments({});
		expect(await lineOf(true, noon(1))).toMatchObject({ status: "waiting" });
		expect(await ItemHistoryModel.countDocuments({})).toBe(before);

		await runBoardTitleSync({ now: noon(1) });
		expect(await lineOf(true, noon(1))).toMatchObject({ status: "write" });
		expect(await ownersOf((await copyOf(bob)).serial)).toEqual([
			["bob", "title", iso(1), null],
			["ann", "created", iso(0), iso(1)],
		]);
	});
});

// The Balance Workshop's staff API (titantf/titan#1706): mods look, admins
// put a change to the staff vote (#1824) and roll back. A change is refused
// when it goes too far, changes nothing or was made on an older version; once
// accepted it leaves an update and a staff log row.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { balanceBase } from "@hype/contracts/balance/base";
import { attributesOf } from "@hype/contracts/balance/changes";
import type {
	BalanceAttribute,
	BalanceListDetail,
	BalanceVersionPage,
} from "@hype/contracts/balance/lists";

import { getWorkshopReview } from "../../../services/workshop-reviews/views";
import { addVoters, settleByVote } from "../../../testing/staff-vote";
import {
	buildApp,
	connect,
	db,
	disconnect,
	errorCode,
	freshData,
	logMessages,
	send,
} from "./maps-commands.testing";

const { BalanceLoadModel, BalanceVersionModel, UpdateEntryModel } = db;
const admin = buildApp("admin");
const mod = buildApp("mod");
const BASE = "/admin/balance/x1000";
const BAT = "tf_weapon_bat";
const KUKRI = "tf_weapon_club";
const DAY_MS = 86_400_000;

beforeAll(connect, 60_000);
beforeEach(async () => {
	await freshData();
	await addVoters();
	await Promise.all([
		BalanceLoadModel.deleteMany({}),
		BalanceVersionModel.deleteMany({}),
		UpdateEntryModel.deleteMany({}),
	]);
});
afterAll(disconnect);

const bat = (damage: string): BalanceAttribute[] => [
	{ name: "fire rate bonus", value: "0.4" },
	{ name: "damage bonus", value: damage },
];
const propose = (
	base: number,
	id: string,
	attributes: BalanceAttribute[],
	as = admin
) =>
	send(as, "POST", BASE, {
		base,
		changes: [{ attributes, id }],
		note: "a test",
	});
/** Staff accept the change of a 201 answer. */
const accept = async (res: Response) => {
	expect(res.status).toBe(201);
	const { reviewId } = (await res.json()) as { reviewId: string };
	await settleByVote(reviewId);
};
const save = async (base: number, id: string, attributes: BalanceAttribute[]) =>
	accept(await propose(base, id, attributes));
const rollBack = (base: number, to: number, as = admin) =>
	send(as, "POST", `${BASE}/rollback`, { base, to });
const list = async () =>
	(await (await mod.request(BASE)).json()) as BalanceListDetail;

describe("saving", () => {
	test("starts as the file; an accepted change is a version, news and a log row", async () => {
		expect(await list()).toEqual({ changes: [], servers: [], version: 0 });

		await save(0, BAT, bat("8.50"));
		const saved = await list();
		expect(saved.version).toBe(1);
		expect(attributesOf("x1000", saved.changes, BAT)).toEqual(bat("8.5"));
		expect(await logMessages()).toContainEqual(
			expect.stringContaining("saved version 1 of the x1000 weapon list: Bat")
		);
		const news = await UpdateEntryModel.findOne().lean();
		expect(news?.title).toBe("x1000 base weapon changes: Bat");
		expect(news?.summary).toBe("Bat: damage bonus 11 to 8.5");
		expect(news?.body?.text).toStartWith("- Bat: damage bonus 11 to 8");
		// In game for a week, and in the list on the site.
		expect(news?.game?.endsAt.getTime()).toBeGreaterThan(Date.now());
		expect(news?.source.kind).toBe("titan");
	});

	test("a subtitle: its text is saved, in the news and in the log", async () => {
		const [line] = balanceBase("ma-subtitles");
		const text = (value: string) =>
			send(admin, "POST", "/admin/balance/ma-subtitles", {
				base: 0,
				changes: [
					{ attributes: [{ name: "text", value }], id: line?.id ?? "" },
				],
				note: "",
			});
		expect((await text('Say "hi"')).status).toBe(400);
		await accept(await text("Run!\nThey come."));
		expect(await logMessages()).toContainEqual(
			expect.stringContaining(
				`saved version 1 of the ma-subtitles list: ${line?.name}`
			)
		);
		expect(await UpdateEntryModel.findOne().lean()).toMatchObject({
			summary: `${line?.name}: Run! They come.`,
			title: `Machine Attacks subtitle changes: ${line?.name}`,
		});
	});

	test("mods cannot save or roll back", async () => {
		expect((await propose(0, BAT, bat("8"), mod)).status).toBe(403);
		expect((await rollBack(0, 0, mod)).status).toBe(403);
		expect((await list()).version).toBe(0);
	});

	test("an older version, nothing new, too far and an unknown weapon", async () => {
		await save(0, BAT, bat("8"));
		const late = await propose(0, KUKRI, bat("8"));
		expect([late.status, await errorCode(late)]).toEqual([
			409,
			"BALANCE_CHANGED",
		]);
		const same = await propose(1, BAT, bat("8.0"));
		expect([same.status, await errorCode(same)]).toEqual([409, "BALANCE_SAME"]);
		const far = await propose(1, BAT, [
			{ name: "fire rate bonus", value: "0.01" },
		]);
		expect(far.status).toBe(400);
		const unknown = await propose(1, "no such weapon", bat("8"));
		expect(unknown.status).toBe(400);
		expect((await list()).version).toBe(1);
		expect(await UpdateEntryModel.countDocuments()).toBe(1);
	});

	test("the staff vote shows every old and new value of the weapon", async () => {
		const res = await propose(0, BAT, bat("8"));
		const { reviewId } = (await res.json()) as { reviewId: string };
		const { edits, lines } = await getWorkshopReview(
			{ id: reviewId, isRoot: false },
			reviewId
		);
		expect(edits).toEqual([
			{
				after: bat("8"),
				before: attributesOf("x1000", [], BAT) ?? [],
				id: BAT,
				name: "Bat",
			},
		]);
		expect(lines).toHaveLength(1);
	});

	test("two changes on the same version: each is accepted and keeps the other", async () => {
		const results = await Promise.all([
			propose(0, BAT, bat("8")),
			propose(0, KUKRI, bat("8")),
		]);
		expect((await list()).version).toBe(0);
		for (const res of results) {
			// biome-ignore lint/performance/noAwaitInLoops: one vote after the other
			await accept(res);
		}
		const { changes, version } = await list();
		expect(version).toBe(2);
		expect(changes.map(({ id }) => id).sort()).toEqual([BAT, KUKRI]);
	});
});

/** The updates players see, oldest first. */
const shown = async () =>
	(
		await UpdateEntryModel.find({ hidden: { $ne: true } })
			.sort({ date: 1, _id: 1 })
			.lean()
	).map(({ summary, title }) => ({ summary, title }));
/** As if everything until now was saved a day ago. */
const aDayLater = async () => {
	for (const version of await BalanceVersionModel.find().lean()) {
		// biome-ignore lint/performance/noAwaitInLoops: a handful of rows
		await BalanceVersionModel.updateOne(
			{ _id: version._id },
			{ $set: { createdAt: new Date(version.createdAt.getTime() - DAY_MS) } }
		);
	}
};

describe("news", () => {
	const old = attributesOf("x1000", [], BAT) ?? [];

	test("a change and its undo close together leave no update, only versions", async () => {
		await save(0, BAT, bat("8"));
		expect(await shown()).toHaveLength(1);
		await save(1, BAT, old);
		expect(await shown()).toEqual([]);
		expect((await list()).version).toBe(2);
		// Changed after all: the same update is back, with the new value.
		await save(2, BAT, bat("7"));
		expect(await shown()).toEqual([
			{
				summary: "Bat: damage bonus 11 to 7",
				title: "x1000 base weapon changes: Bat",
			},
		]);
		expect(await UpdateEntryModel.countDocuments()).toBe(1);
	});

	test("changes close together are one update, from the start to the end", async () => {
		await save(0, BAT, bat("8"));
		await save(1, BAT, bat("6"));
		await save(2, KUKRI, bat("6"));
		const [news, ...more] = await shown();
		expect(more).toEqual([]);
		expect(news?.title).toBe("x1000 base weapon changes: Bat, Kukri");
		expect(news?.summary).toStartWith("Bat: damage bonus 11 to 6");
	});

	test("a change a day later is an update of its own", async () => {
		await save(0, BAT, bat("8"));
		await aDayLater();
		await save(1, BAT, bat("6"));
		expect((await shown()).map(({ summary }) => summary)).toEqual([
			"Bat: damage bonus 11 to 8",
			"Bat: damage bonus 8 to 6",
		]);
	});

	test("one that staff rewrote stays, and the next change gets its own", async () => {
		await save(0, BAT, bat("8"));
		await UpdateEntryModel.updateOne(
			{},
			{ $set: { staffEditedAt: new Date(), summary: "Ours" } }
		);
		await save(1, BAT, bat("6"));
		expect((await shown()).map(({ summary }) => summary)).toEqual([
			"Ours",
			"Bat: damage bonus 8 to 6",
		]);
	});

	test("a subtitle: capitals and punctuation are no news, new words are", async () => {
		const [line] = balanceBase("ma-subtitles");
		const was = line?.attributes[0]?.value ?? "";
		const text = async (base: number, value: string) =>
			accept(
				await send(admin, "POST", "/admin/balance/ma-subtitles", {
					base,
					changes: [
						{ attributes: [{ name: "text", value }], id: line?.id ?? "" },
					],
					note: "",
				})
			);
		await text(0, `${was.toUpperCase()}!!`);
		expect(await UpdateEntryModel.countDocuments()).toBe(0);
		await text(1, `${was} Run!`);
		expect(await shown()).toHaveLength(1);
		await text(2, `${was}...`);
		expect(await shown()).toEqual([]);
	});
});

describe("history", () => {
	test("a roll back is a new version, and ends the news of what it undid", async () => {
		await save(0, BAT, bat("8"));
		await aDayLater();
		await save(1, KUKRI, bat("6"));
		await aDayLater();
		const back = await rollBack(2, 1);
		expect(back.status).toBe(200);
		const now = (await back.json()) as BalanceListDetail;
		expect(now.version).toBe(3);
		expect(now.changes.map(({ id }) => id)).toEqual([BAT]);

		const page = (await (
			await mod.request(`${BASE}/versions`)
		).json()) as BalanceVersionPage;
		expect(
			page.items.map((v) => [
				v.number,
				v.live,
				v.restored,
				v.source,
				v.diffs.map(({ name }) => name),
			])
		).toEqual([
			[3, true, 1, "rollback", ["Kukri"]],
			[2, false, null, "edit", ["Kukri"]],
			[1, false, null, "edit", ["Bat"]],
		]);
		expect(page.next).toBeNull();
		expect(page.items.at(-1)?.note).toBe("a test");

		const running = await UpdateEntryModel.find({
			"game.endsAt": { $gt: new Date(Date.now() + 1000) },
		}).lean();
		expect(running.map(({ summary }) => summary).sort()).toHaveLength(2);
		expect(running.some(({ summary }) => summary.includes("Bat"))).toBe(true);
	});

	test("a roll back close to the change takes only that out of the update", async () => {
		await save(0, BAT, bat("8"));
		await save(1, KUKRI, bat("6"));
		expect((await rollBack(2, 1)).status).toBe(200);
		expect(await shown()).toEqual([
			{
				summary: "Bat: damage bonus 11 to 8",
				title: "x1000 base weapon changes: Bat",
			},
		]);
		const news = await UpdateEntryModel.findOne().lean();
		expect(news?.game?.endsAt.getTime()).toBeGreaterThan(Date.now());
		expect((await rollBack(3, 0)).status).toBe(200);
		expect(await shown()).toEqual([]);
	});

	test("version 0 is the file; a version that never was is a 404", async () => {
		await save(0, BAT, bat("8"));
		expect((await rollBack(1, 7)).status).toBe(404);
		const back = await rollBack(1, 0);
		expect((await back.json()) as BalanceListDetail).toMatchObject({
			changes: [],
			version: 2,
		});
	});
});

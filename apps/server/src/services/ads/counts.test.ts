// The counter of sponsor lines (#953): one row a day, line and place, exact
// under many counts at once, and only for lines and viewers that count.
//
// Run: bun test src/services/ads/counts.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { AdDayModel, mongoose, SponsorLineModel } from "@hype/db";

import type { SponsorViewer } from "../chat/sponsor-lines";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { countAd, countGameSponsorLine, countSiteSponsorLine } from "./counts";

setDefaultTimeout(30_000);

const NOW = new Date("2026-12-24T23:59:59Z");
const MINUTE = 60_000;
const SERVER = "0123456789abcdef01234567";
const adult = { ageBracket: "18plus", plusUntil: null };
const at = (minutes: number) => new Date(NOW.getTime() + minutes * MINUTE);

const book = async (patch: Record<string, unknown> = {}) => {
	const line = await SponsorLineModel.create({
		createdById: new mongoose.Types.ObjectId(),
		endsAt: at(60),
		href: "https://example.com/titan",
		price: "Example price",
		sponsor: "Example",
		startsAt: at(-60),
		status: "approved",
		surfaces: ["site"],
		text: "Example text.",
		...patch,
	});
	return String(line._id);
};

beforeAll(async () => {
	await setupGameTests(["AdDay", "SponsorLine"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

describe("sponsor line counts", () => {
	test("many at once end in one exact row, the next day gets its own", async () => {
		const lineId = await book();
		await Promise.all(
			Array.from({ length: 20 }, () =>
				countGameSponsorLine(lineId, SERVER, NOW)
			)
		);
		await countGameSponsorLine(lineId, SERVER, at(1));
		const rows = await AdDayModel.find({}).sort({ day: 1 }).lean();
		expect(rows.map((r) => [r.day, r.shown, r.opened])).toEqual([
			["2026-12-24", 20, 0],
			["2026-12-25", 1, 0],
		]);
	});

	test("shown and opened share the row of the day", async () => {
		const lineId = await book();
		const key = { lineId, place: "web", source: "message" } as const;
		await countAd({ ...key, kind: "shown" }, NOW);
		await countAd({ ...key, kind: "shown" }, NOW);
		await countAd({ ...key, kind: "opened" }, NOW);
		const rows = await AdDayModel.find({}).lean();
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ opened: 1, shown: 2 });
	});

	test("a line that cannot be counted is logged, never thrown", async () => {
		await countGameSponsorLine("not-an-id", SERVER, NOW);
		expect(await AdDayModel.countDocuments({})).toBe(0);
	});

	test("the page counts only a line it can show, for a viewer who gets one", async () => {
		const count = (id: string, viewer: SponsorViewer = adult) =>
			countSiteSponsorLine(viewer, { id, kind: "shown" }, NOW);
		expect(await count(await book())).toBe(true);
		// The page may still be open just after the end.
		expect(await count(await book({ endsAt: at(-5) }))).toBe(true);

		expect(await count(await book({ endsAt: at(-11) }))).toBe(false);
		expect(await count(await book({ startsAt: at(1) }))).toBe(false);
		expect(await count(await book({ status: "pending" }))).toBe(false);
		expect(await count(await book({ status: "removed" }))).toBe(false);
		expect(await count(await book({ surfaces: ["game"] }))).toBe(false);
		expect(await count(SERVER)).toBe(false);
		const line = await book();
		expect(await count(line, { ...adult, ageBracket: "under18" })).toBe(false);
		expect(await count(line, { ...adult, plusUntil: at(60) })).toBe(false);
		expect(await AdDayModel.countDocuments({})).toBe(2);
	});
});

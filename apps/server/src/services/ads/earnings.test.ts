// The ad earnings page's data (#953): only what is recorded, unknown stays
// unknown, and a replaced or removed figure leaves its old numbers in the
// staff log.
//
// Run: bun test src/services/ads/earnings.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import type { AdFigureInput } from "@hype/contracts/ad-earnings";
import {
	AdFigureModel,
	GameServerModel,
	mongoose,
	ServerLogModel,
	SponsoredServerModel,
	SponsorLineModel,
	StartupInvoiceModel,
	StartupOrderModel,
} from "@hype/db";

import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { countAd } from "./counts";
import { adEarnings, removeAdFigure, saveAdFigure } from "./earnings";

setDefaultTimeout(30_000);

const NOW = new Date("2026-12-24T12:00:00Z");
const DAY_MS = 86_400_000;
const daysOn = (days: number) => new Date(NOW.getTime() + days * DAY_MS);
const newId = () => new mongoose.Types.ObjectId();
const actor = { id: newId(), name: "Staff" };

const figure: AdFigureInput = {
	cents: 1234,
	currency: "USD",
	day: "2026-12-23",
	opened: null,
	payer: "Example network",
	place: "web",
	shown: 900,
	source: "slot",
};

const createServer = (legacyId: number) =>
	GameServerModel.create({
		address: `192.0.2.${legacyId}:27015`,
		alias: `Server ${legacyId}`,
		legacyId,
	});

const createOrder = (number: number) =>
	StartupOrderModel.create({
		amountCents: 1000,
		gamemode: "mvm",
		nextPaymentAt: daysOn(30),
		number,
		plan: "Monthly",
		region: "SEA",
		userId: newId(),
	});

const createInvoice = (
	number: number,
	orderId: mongoose.Types.ObjectId,
	patch: Record<string, unknown> = {}
) =>
	StartupInvoiceModel.create({
		description: "Example",
		itemId: "example",
		number,
		orderId,
		paidAt: NOW,
		priceCents: 1000,
		status: "paid",
		userId: newId(),
		...patch,
	});

beforeAll(async () => {
	await setupGameTests([
		"AdDay",
		"AdFigure",
		"ServerLog",
		"SponsoredServer",
		"SponsorLine",
		"StartupInvoice",
		"StartupOrder",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

describe("adEarnings", () => {
	test("nothing recorded gives an empty page, not zeros", async () => {
		expect(await adEarnings(7, NOW)).toEqual({
			bookings: [],
			countedSince: null,
			figures: [],
			from: "2026-12-18",
			places: [],
			rows: [],
			to: "2026-12-24",
		});
	});

	test("a sponsor line shows its counts, its price only as text", async () => {
		const server = await createServer(7);
		const line = await SponsorLineModel.create({
			approvedAt: NOW,
			createdById: newId(),
			endsAt: daysOn(1),
			href: "https://example.com/titan",
			price: "20 a week",
			sponsor: "Example",
			startsAt: daysOn(-1),
			status: "approved",
			surfaces: ["game", "site"],
			text: "Example text.",
		});
		const lineId = String(line._id);
		const place = String(server._id);
		await countAd({ kind: "shown", lineId, place, source: "line" }, NOW);
		await countAd({ kind: "shown", lineId, place, source: "line" }, NOW);

		const page = await adEarnings(7, NOW);
		expect(page.countedSince).toBe("2026-12-24");
		expect(page.places).toEqual([{ id: place, name: "#7 Server 7" }]);
		expect(page.rows).toEqual([
			{
				day: "2026-12-24",
				earned: null,
				opened: null,
				payer: null,
				place,
				shown: 2,
				source: "line",
			},
		]);
		expect(page.bookings).toHaveLength(1);
		expect(page.bookings[0]).toMatchObject({
			id: lineId,
			price: "20 a week",
			shown: { game: 2, site: null },
			siteOpened: null,
			state: "live",
		});
	});

	test("paid invoices count for their server, an order without one is named", async () => {
		const server = await createServer(8);
		const [linked, loose] = await Promise.all([
			createOrder(41),
			createOrder(42),
		]);
		await SponsoredServerModel.create({
			gameServerId: server._id,
			orderId: linked._id,
			source: "order",
			userId: newId(),
		});
		await createInvoice(1, linked._id);
		await createInvoice(2, linked._id, { status: "pending_setup" });
		await createInvoice(3, loose._id, { priceCents: 700 });
		await createInvoice(4, loose._id, { status: "pending_payment" });
		await createInvoice(5, loose._id, { paidAt: daysOn(-7) });

		const page = await adEarnings(7, NOW);
		const nameOf = new Map(page.places.map((p) => [p.id, p.name]));
		expect(
			page.rows.map((r) => [nameOf.get(r.place), r.source, r.earned]).sort()
		).toEqual([
			["#8 Server 8", "server", [{ cents: 2000, currency: "USD" }]],
			[
				"Order #42 (no server linked)",
				"server",
				[{ cents: 700, currency: "USD" }],
			],
		]);
	});
});

describe("staff figures", () => {
	test("the same day and network again replaces the figure", async () => {
		const first = await saveAdFigure(actor, figure, NOW);
		const second = await saveAdFigure(
			actor,
			{ ...figure, cents: null, payer: "EXAMPLE network", shown: 950 },
			NOW
		);
		expect(second.id).toBe(first.id);
		expect(await AdFigureModel.countDocuments({})).toBe(1);

		const page = await adEarnings(7, NOW);
		expect(page.figures).toEqual([second]);
		expect(page.rows).toHaveLength(1);
		expect(page.rows[0]).toMatchObject({ earned: null, shown: 950 });
		// The old numbers are in both lines: entered, then "was".
		const logs = await ServerLogModel.find({}).lean();
		const old = logs.filter((l) => JSON.stringify(l).includes("12.34 USD"));
		expect(old).toHaveLength(2);
	});

	test("many saves at once keep one figure", async () => {
		await Promise.all(
			Array.from({ length: 5 }, () => saveAdFigure(actor, figure, NOW))
		);
		expect(await AdFigureModel.countDocuments({})).toBe(1);
	});

	test("a day to come and an unknown server are refused", async () => {
		await expect(
			saveAdFigure(actor, { ...figure, day: "2026-12-25" }, NOW)
		).rejects.toThrow("not come yet");
		await expect(
			saveAdFigure(actor, { ...figure, place: String(newId()) }, NOW)
		).rejects.toThrow("Game server not found");
		expect(await AdFigureModel.countDocuments({})).toBe(0);
	});

	test("a removed figure is gone, and only once", async () => {
		const { id } = await saveAdFigure(actor, figure, NOW);
		await removeAdFigure(actor, id);
		expect((await adEarnings(7, NOW)).rows).toEqual([]);
		await expect(removeAdFigure(actor, id)).rejects.toThrow("not found");
	});
});

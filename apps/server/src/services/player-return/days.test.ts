// Counting, saving and reading days against a real database (#2091).
//
// Run: bun test src/services/player-return/days.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	type PlayerReturnQuery,
	playerReturnQuerySchema,
	playerReturnSchema,
} from "@hype/contracts/player-return";
import {
	GamePlaytimeDayModel,
	GameServerModel,
	PlayerReturnDayModel,
	ReferralModel,
	type ReferralStatus,
	ServerConnectModel,
} from "@hype/db";

import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { countDay, lastDay, saveDay, saveRecentDays } from "./days";
import { playerReturn } from "./read";

setDefaultTimeout(30_000);

const NOW = new Date("2026-12-22T00:20:00Z");
const [A, B, C] = [
	"76561198000000001",
	"76561198000000002",
	"76561198000000003",
] as const;

const joinAt = (
	steamId: string,
	iso: string,
	patch: Record<string, unknown> = {}
) =>
	ServerConnectModel.create({
		createdAt: new Date(iso),
		map: "mvm_decoy",
		server: "Old name",
		steamId,
		...patch,
	});
const playOn = (steamId: string, day: string, total: number) =>
	GamePlaytimeDayModel.create({
		day,
		expiresAt: new Date("2027-03-01T00:00:00Z"),
		steamId,
		total,
	});
const ask = (query: Partial<PlayerReturnQuery> = {}, now = NOW) =>
	playerReturn({ ...playerReturnQuerySchema.parse({}), ...query }, now);

const createServer = () =>
	GameServerModel.create({
		address: "192.0.2.1:27015",
		alias: "Hong Kong 1",
		legacyId: 1,
		tags: ["mvm"],
	});

beforeAll(async () => {
	await setupGameTests([
		"GamePlaytimeDay",
		"PlayerReturnDay",
		"Referral",
		"ServerConnect",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

describe("a counted day", () => {
	test("reads the joins and play time of that UTC day only", async () => {
		const server = await createServer();
		const at = { serverId: server._id };
		await Promise.all([
			joinAt(B, "2026-12-12T23:59:59Z", at),
			joinAt(A, "2026-12-13T00:00:00Z", at),
			joinAt(B, "2026-12-13T23:59:59Z", at),
			joinAt(C, "2026-12-14T00:00:00Z", at),
			joinAt(A, "2026-12-15T10:00:00Z", at),
			playOn(A, "2026-12-13", 700),
			playOn(A, "2026-12-15", 300),
			playOn(B, "2026-12-13", 20),
		]);
		const { rows } = await countDay("2026-12-13", NOW);
		expect(rows.find((row) => row.segment === "new")).toMatchObject({
			back1: 0,
			back3: 1,
			back7: 1,
			connected: 1,
			gotIn: 1,
			modes: ["Mann vs. Machine"],
			played10: 1,
			serverId: String(server._id),
		});
		expect(rows.find((row) => row.segment === "returning")).toMatchObject({
			connected: 1,
			gotIn: 0,
		});
	});

	test("today, the days before the record and deleted days are refused", async () => {
		expect(lastDay(NOW)).toBe("2026-12-21");
		await expect(countDay("2026-12-22", NOW)).rejects.toThrow();
		await expect(countDay("2026-12-12", NOW)).rejects.toThrow();
		await expect(
			countDay("2026-12-13", new Date("2027-01-25T00:20:00Z"))
		).rejects.toThrow();
	});

	test("saving a day again replaces it", async () => {
		await joinAt(A, "2026-12-20T10:00:00Z");
		await saveDay(await countDay("2026-12-20", NOW));
		await joinAt(B, "2026-12-20T11:00:00Z");
		await saveDay(await countDay("2026-12-20", NOW));
		const saved = await PlayerReturnDayModel.find().lean();
		expect(saved).toHaveLength(1);
		expect(saved[0]?.rows[0]?.connected).toBe(2);
		expect(JSON.stringify(saved)).not.toContain(A);
	});
});

describe("the nightly run", () => {
	test("counts the last ten days and later rewards of older ones", async () => {
		await joinAt(A, "2026-12-13T10:00:00Z");
		const referral = await ReferralModel.create({
			createdAt: new Date("2026-12-13T10:00:00Z"),
			referredSteamId: A,
			referrerSteamId: B,
			status: "waiting",
		});
		const early = await saveRecentDays(NOW);
		expect(early.days).toBe(9);
		expect(early.players).toBe(1);

		await ReferralModel.updateOne(
			{ _id: referral._id },
			{ $set: { status: "paid" } }
		);
		const late = new Date("2027-01-05T00:20:00Z");
		expect(await saveRecentDays(late)).toMatchObject({
			days: 10,
			referralDays: 1,
		});
		const saved = await PlayerReturnDayModel.findOne({ day: "2026-12-13" });
		expect(saved?.referrals).toMatchObject({ invited: 1, paid: 1, waiting: 0 });
		expect(saved?.countedAt).toEqual(NOW);
	});
});

describe("the page", () => {
	test("sums the filtered rows and marks windows that are not over", async () => {
		const server = await createServer();
		await Promise.all([
			joinAt(A, "2026-12-20T10:00:00Z", {
				entered: true,
				launcher: true,
				loadSeconds: 40,
				serverId: server._id,
			}),
			joinAt(B, "2026-12-20T11:00:00Z", { map: "koth_harvest" }),
			joinAt(C, "2026-12-20T12:00:00Z", { entered: false }),
			playOn(A, "2026-12-20", 700),
		]);
		await saveRecentDays(NOW);

		const all = await ask();
		expect(playerReturnSchema.parse(all)).toEqual(all);
		expect(all).toMatchObject({
			from: "2026-12-13",
			loading: { new: { left: 1, medianSeconds: 40, recorded: 2 } },
			options: {
				maps: ["koth_harvest", "mvm_decoy"],
				modes: ["King of the Hill", "Mann vs. Machine"],
				servers: [{ id: String(server._id), name: "Hong Kong 1" }],
			},
			to: "2026-12-21",
			updatedAt: NOW.toISOString(),
		});
		expect(all.days.map(({ day }) => day)).toHaveLength(9);
		const the20th = (answer: typeof all) =>
			answer.days.find(({ day }) => day === "2026-12-20");
		expect(the20th(all)).toMatchObject({
			complete: { back1: true, back3: false, back7: false },
			players: { new: { connected: 3, gotIn: 1, played10: 1 } },
		});

		const connected = async (query: Partial<PlayerReturnQuery>) =>
			the20th(await ask(query))?.players.new.connected;
		expect(await connected({ server: String(server._id) })).toBe(1);
		expect(await connected({ mode: "King of the Hill" })).toBe(1);
		expect(await connected({ map: "mvm_decoy" })).toBe(2);
		expect(await connected({ launcher: "yes" })).toBe(1);
		expect(await connected({ launcher: "unknown" })).toBe(2);
		expect(await connected({ launcher: "no" })).toBe(0);
	});

	test("referrals are per week from Monday, whatever the filter", async () => {
		await Promise.all(
			(
				[
					["2026-12-13T10:00:00Z", "paid"],
					["2026-12-14T10:00:00Z", "waiting"],
					["2026-12-20T10:00:00Z", "capped"],
				] satisfies [string, ReferralStatus][]
			).map(([createdAt, status], index) =>
				ReferralModel.create({
					createdAt: new Date(createdAt),
					referredSteamId: `7656119800000010${index}`,
					referrerSteamId: A,
					status,
				})
			)
		);
		await saveRecentDays(NOW);
		const { referrals } = await ask({ map: "none" });
		expect(referrals).toEqual([
			{
				closed: 0,
				days: 1,
				invited: 0,
				paid: 0,
				waiting: 0,
				week: "2026-12-21",
			},
			{
				closed: 1,
				days: 7,
				invited: 2,
				paid: 0,
				waiting: 1,
				week: "2026-12-14",
			},
			{
				closed: 0,
				days: 1,
				invited: 1,
				paid: 1,
				waiting: 0,
				week: "2026-12-07",
			},
		]);
	});

	test("nothing saved is an empty answer", async () => {
		expect(await ask()).toMatchObject({
			days: [],
			referrals: [],
			updatedAt: null,
		});
	});
});

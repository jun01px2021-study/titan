// Jobs take turns on the board (#853): the ones that waited longest go next,
// a job does not come back while others wait, a second run on one day changes
// nothing, and guild contracts are never offered. Against the local replica
// set (the shared test database).
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { CHRISTMAS_2026 } from "@hype/contracts/flair-catalog";
import {
	ContractModel,
	ContractOfferModel,
	ContractTaskModel,
	GameContractMetaModel,
	mongoose,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { pickTurns, TURNS_PER_DAY } from "./contract-rotation";
import { restockContracts } from "./contracts";

setDefaultTimeout(60_000);

const DAY = 86_400_000;
const START = Date.UTC(2026, 11, 22);
/** The daily run, a moment after midnight; a little earlier each day. */
const midnight = (day: number) => new Date(START + day * DAY + 900 - day * 50);

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

async function makeContracts(
	count: number,
	name: string,
	extra: Record<string, unknown> = {},
	category?: "class" | "job" | "side"
) {
	const rows = await ContractModel.insertMany(
		Array.from({ length: count }, (_, i) => ({
			chance: 100,
			expireSeconds: 86_400,
			maxQuantity: 2,
			name: `${name} ${i}`,
			...extra,
		}))
	);
	await ContractTaskModel.insertMany(
		rows.map((r) => ({ contractId: r._id, description: "Kills", goal: 5 }))
	);
	if (category) {
		await GameContractMetaModel.insertMany(
			rows.map((r) => ({ category, contractId: r._id }))
		);
	}
	return rows.map((r) => String(r._id));
}

/** Contracts with an offer that is still good an hour after `now`. */
const onBoard = async (now: Date) =>
	(
		await ContractOfferModel.distinct("contractId", {
			expiresAt: { $gt: new Date(now.getTime() + 3_600_000) },
		})
	).map(String);

const restock = (now: Date) =>
	restockContracts({ now, runKey: `test:${now.toISOString()}` });

describe("pickTurns", () => {
	const at = (id: string, day: number | null) => ({
		id,
		lastOfferedAt: day === null ? null : midnight(day),
	});
	const asIs = <T>(items: readonly T[]) => [...items];

	test("never offered first, then the longest wait; today's picks stay", () => {
		const waiting = [at("a", 3), at("b", 1), at("c", null), at("d", 5)];
		const { fresh, kept } = pickTurns(waiting, 3, midnight(5), asIs);
		expect(kept.map((c) => c.id)).toEqual(["d"]);
		expect(fresh.map((c) => c.id)).toEqual(["c", "b"]);
	});

	test("nothing new once the day is full", () => {
		const waiting = [at("a", 5), at("b", 5), at("c", null)];
		expect(pickTurns(waiting, 2, midnight(5), asIs).fresh).toEqual([]);
	});
});

describe("restock with turns", () => {
	test("no job comes back before every other job had its turn", async () => {
		const ids = await makeContracts(TURNS_PER_DAY.job * 3, "Pool", {}, "job");
		const seen: string[] = [];
		for (const day of [0, 1, 2]) {
			// biome-ignore lint/performance/noAwaitInLoops: one day after the other
			await restock(midnight(day));
			const today = await onBoard(midnight(day));
			expect(today).toHaveLength(TURNS_PER_DAY.job);
			seen.push(...today);
		}
		expect([...seen].sort()).toEqual([...ids].sort());
		// Then the first day's jobs come round again.
		await restock(midnight(3));
		const again = await onBoard(midnight(3));
		expect([...again].sort()).toEqual(seen.slice(0, TURNS_PER_DAY.job).sort());
	});

	test("a second run on the same day changes nothing", async () => {
		await makeContracts(TURNS_PER_DAY.job * 2, "Pool", {}, "job");
		await restock(midnight(0));
		const first = await onBoard(midnight(0));
		const later = new Date(midnight(0).getTime() + 6 * 3_600_000);
		expect((await restock(later)).stocked).toBe(0);
		expect((await onBoard(later)).sort()).toEqual(first.sort());
	});

	test("event, season, rare and class contracts take no turn", async () => {
		const always = [
			...(await makeContracts(2, "Festive", { season: CHRISTMAS_2026.id })),
			...(await makeContracts(2, "Snow", { event: "christmas" })),
			...(await makeContracts(2, "Rank", {}, "class")),
		];
		await makeContracts(TURNS_PER_DAY.job + 5, "Pool", {}, "job");
		for (const day of [0, 1]) {
			// biome-ignore lint/performance/noAwaitInLoops: one day after the other
			await restock(midnight(day));
			// One-day offers that end seconds after this run are filled again.
			const today = await onBoard(midnight(day));
			expect(today).toEqual(expect.arrayContaining(always));
			expect(today).toHaveLength(TURNS_PER_DAY.job + always.length);
		}
	});

	test("a guild contract is never offered, even when asked for", async () => {
		const [guild] = await makeContracts(1, "Guild", { origin: "guild" });
		await restock(midnight(0));
		await restockContracts({
			contractIds: [new mongoose.Types.ObjectId(guild)],
			now: midnight(0),
		});
		expect(await ContractOfferModel.countDocuments({})).toBe(0);
	});
});

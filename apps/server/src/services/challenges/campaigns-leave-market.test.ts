// Campaigns are not on the Market (#1627): the copies leave the board, one a
// player holds can still be finished and costs nothing, and a fee paid on a
// copy goes back once, however often the step runs.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	ContractModel,
	ContractOfferModel,
	ContractRunModel,
	ContractTaskModel,
	GameContractMetaModel,
	LawModuleModel,
	LedgerEntryModel,
	mongoose,
	NotificationModel,
	ProfileModel,
} from "@hype/db";
import { debit } from "@hype/db/lib/wallet";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { dropFeeCents } from "../game/challenges-contracts/contract-fees";
import { contractInfos } from "../game/challenges-contracts/contract-info";
import { sweepOverdueContracts } from "../game/challenges-contracts/contract-sweep";
import { purgeDisabledRuns, restockContracts } from "../progression/contracts";
import { campaignsLeaveMarket } from "./campaigns-leave-market";

type Id = mongoose.Types.ObjectId;

setDefaultTimeout(60_000);

const NOW = new Date("2026-12-24T12:00:00Z");
const DAY = 86_400_000;
const START = 100_000;
const FEE = 9410;

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await Promise.all([ContractModel.init(), LedgerEntryModel.init()]);
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

/** A contract with a goal, a time limit and an offer. */
async function contract(name: string, extra: Record<string, unknown> = {}) {
	const module =
		(await LawModuleModel.findOne({ code: "kill" }).lean()) ??
		(await LawModuleModel.create({ code: "kill" }));
	const { _id: contractId } = await ContractModel.create({ name, ...extra });
	await Promise.all([
		GameContractMetaModel.create({
			category: "job",
			contractId,
			level: 2,
			timeLimitSeconds: 172_800,
		}),
		ContractOfferModel.create({
			contractId,
			expiresAt: new Date(NOW.getTime() + DAY),
		}),
		ContractTaskModel.create({ contractId, goal: 5, lawModuleId: module._id }),
	]);
	return contractId;
}

const copy = (name: string, extra: Record<string, unknown> = {}) =>
	contract(name, {
		campaignSetId: new mongoose.Types.ObjectId(),
		origin: "campaign",
		...extra,
	});

async function player() {
	const userId = new mongoose.Types.ObjectId();
	await ProfileModel.create({
		credits: START,
		name: "Runner",
		steamId: `765611980${String(userId).slice(-8)}`,
		userId,
	});
	return userId;
}

const creditsOf = async (userId: Id) =>
	(await ProfileModel.findOne({ userId }).lean())?.credits;

/** A run the player dropped (or was late with), and the fee they paid. */
async function paidFee(
	userId: Id,
	contractId: Id,
	reason = "game:contracts.abandon"
) {
	const run = await ContractRunModel.create({
		acceptedAt: new Date(NOW.getTime() - DAY),
		category: "job",
		contractId,
		status: reason.endsWith("overdue") ? "overdue" : "abandoned",
		userId,
	});
	await debit(userId, "credits", FEE, {
		meta: { runId: String(run._id) },
		reason,
	});
}

describe("campaigns leave the Market", () => {
	test("every copy is off, on the board or parked; other jobs stay", async () => {
		const episode = await copy("Episode 3");
		const parked = await copy("Part 10", { enabled: false, parkedAt: NOW });
		const job = await contract("Clean Sweep", { origin: "pool" });

		const first = await campaignsLeaveMarket(NOW);
		expect([...first.copies].sort()).toEqual(["Episode 3", "Part 10"]);
		expect(first).toMatchObject({ offers: 2, returned: [] });

		await restockContracts({ now: NOW });
		const offered = await ContractOfferModel.distinct("contractId");
		expect(offered.map(String)).toEqual([String(job)]);
		for (const row of await ContractModel.find({
			_id: { $in: [episode, parked] },
		}).lean()) {
			expect(row.enabled).toBe(false);
			expect(row.parkedAt ?? null).toBeNull();
		}

		expect(await campaignsLeaveMarket(NOW)).toEqual({
			copies: [],
			offers: 0,
			returned: [],
		});
	});

	test("a held copy stays and costs nothing to drop or to be late with", async () => {
		const userId = await player();
		const contractId = await copy("Episode 3");
		const acceptedAt = new Date(NOW.getTime() - 5 * DAY);
		const run = await ContractRunModel.create({
			acceptedAt,
			category: "job",
			contractId,
			status: "active",
			userId,
		});
		await campaignsLeaveMarket(NOW);
		await purgeDisabledRuns();
		await sweepOverdueContracts(NOW);

		expect((await ContractRunModel.findById(run._id).lean())?.status).toBe(
			"active"
		);
		const info = (await contractInfos([contractId])).get(String(contractId));
		if (!info) {
			throw new Error("the held contract is gone");
		}
		expect(dropFeeCents(acceptedAt, info, NOW)).toBe(0);
		expect(await creditsOf(userId)).toBe(START);
	});

	test("a fee paid on a copy goes back once, one on another job does not", async () => {
		const [dropped, late, other] = await Promise.all([
			player(),
			player(),
			player(),
		]);
		const contractId = await copy("Part 10");
		await paidFee(dropped, contractId);
		await paidFee(late, contractId, "game:contracts.overdue");
		await paidFee(other, await contract("Clean Sweep", { origin: "pool" }));

		// Two servers at the same moment, then the next hour.
		const both = await Promise.all([
			campaignsLeaveMarket(NOW),
			campaignsLeaveMarket(NOW),
		]);
		const returned = both.flatMap((report) => report.returned);
		expect(returned.map((fee) => fee.cents)).toEqual([FEE, FEE]);
		expect((await campaignsLeaveMarket(NOW)).returned).toEqual([]);

		expect(await creditsOf(dropped)).toBe(START);
		expect(await creditsOf(late)).toBe(START);
		expect(await creditsOf(other)).toBe(START - FEE);
		const rows = await LedgerEntryModel.find({
			reason: "site:contracts.campaignFeeReturn",
		}).lean();
		expect(rows.map((row) => row.refId).sort()).toEqual(
			returned.map((fee) => fee.feeId).sort()
		);
		expect(
			await NotificationModel.countDocuments({
				recipientId: { $in: [dropped, late] },
				type: "contracts.feeReturned",
			})
		).toBe(2);
		expect(await NotificationModel.countDocuments({ recipientId: other })).toBe(
			0
		);
	});
});

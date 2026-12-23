// #482 from the game server's side: a daily contract the
// `contracts-ensure-season-tag` job tagged is a rewarded season run once it is
// turned in through the game event (contracts.turnIn), and a weekly one is not.
import { expect, setSystemTime, test } from "bun:test";
import { CHRISTMAS_2026 } from "@hype/contracts/flair-catalog";
import {
	ContractModel,
	ContractOfferModel,
	ContractRunModel,
	ContractTaskModel,
	GameContractMetaModel,
	type mongoose,
} from "@hype/db";
import { ContractsSectionSchema } from "@hype/game-contract";

import { ensureSeasonContracts } from "../../challenges/season-contracts";
import { createSimServer } from "../testing/sim";
import {
	A,
	counters,
	DAY,
	emit,
	join,
	sectionOf,
	seedModules,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";

setupSuite();

type Id = mongoose.Types.ObjectId;

/** A one-task job on the board, its offer lasting `expireSeconds`. */
async function boardContract(name: string, expireSeconds: number, kill: Id) {
	const contract = await ContractModel.create({
		enabled: true,
		expireSeconds,
		name,
	});
	await GameContractMetaModel.create({
		author: "Saxton Hale",
		contractId: contract._id,
		level: 1,
		timeLimitSeconds: 3 * 3600,
	});
	await ContractTaskModel.create({
		contractId: contract._id,
		description: "Kills",
		goal: 3,
		lawModuleId: kill,
	});
	const offer = await ContractOfferModel.create({
		contractId: contract._id,
		expiresAt: new Date(Date.now() + DAY),
		slot: 0,
		stockedAt: new Date(),
	});
	return String(offer._id);
}

/** Take the offer, finish its task in game and turn it in. */
async function play(offerId: string) {
	await emit("contracts.accept", A, { offerId }, true);
	const snap = await suite.sim.snapshot(A, { sections: ["contracts"] });
	const { active } = ContractsSectionSchema.parse(sectionOf(snap, "contracts"));
	const task = active?.tasks[0];
	counters(A, { [`contract:${active?.runId}:${task?.id}`]: 3 });
	await suite.sim.flush();
	const turnIn = await emit(
		"contracts.turnIn",
		A,
		{ runId: active?.runId },
		true
	);
	expect(turnIn.result?.status).toBe("applied");
}

/** Turned-in runs of the player's contracts that carry the season's tag. */
async function seasonRuns(userId: Id) {
	const tagged = await ContractModel.find({ season: CHRISTMAS_2026.id }).lean();
	return await ContractRunModel.countDocuments({
		contractId: { $in: tagged.map((contract) => contract._id) },
		status: "rewarded",
		userId,
	});
}

test("a tagged daily contract turned in is a run of the season", async () => {
	setSystemTime(new Date(Date.UTC(2026, 11, 20, 12)));
	try {
		suite.sim = await createSimServer(suite.app);
		const userId = await join(A);
		const { kill } = await seedModules();
		const daily = await boardContract("Quick Feet", 86_400, kill);
		const weekly = await boardContract("Iron Wall", 604_800, kill);
		expect((await ensureSeasonContracts()).tagged).toBe(1);
		expect(await seasonRuns(userId)).toBe(0);

		await play(daily);
		expect(await seasonRuns(userId)).toBe(1);

		await play(weekly);
		expect(await seasonRuns(userId)).toBe(1);
	} finally {
		setSystemTime();
	}
});

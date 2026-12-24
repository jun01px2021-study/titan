#!/usr/bin/env bun
/**
 * Dev/test only: a contract on the board for the e2e flow of the Contracts
 * page (#1667), and moving on or finishing the one a demo user holds, which
 * only a game server can do otherwise.
 *
 *   HYPE_TEST_SESSIONS=true bun src/scripts/test-contract.ts --user u06 --name "Some name" [--kind side]
 *   HYPE_TEST_SESSIONS=true bun src/scripts/test-contract.ts --user u06 --progress 2
 *   HYPE_TEST_SESSIONS=true bun src/scripts/test-contract.ts --user u06 --finish [--name "Some name"]
 *   HYPE_TEST_SESSIONS=true bun src/scripts/test-contract.ts --user u06 --clear
 *
 * With --name, the contracts the user still holds are closed first, unless
 * --keep is given too. --clear only closes them. Refuses wherever test sessions are refused (NODE_ENV
 * production, https auth origin, no opt-in).
 */
import { parseArgs } from "node:util";
import type { mongoose as Mongoose } from "@hype/db";

const { values: args } = parseArgs({
	options: {
		clear: { default: false, type: "boolean" },
		finish: { default: false, type: "boolean" },
		keep: { default: false, type: "boolean" },
		kind: { default: "job", type: "string" },
		name: { default: "", type: "string" },
		progress: { default: "", type: "string" },
		user: { default: "u06", type: "string" },
	},
});

process.env.JOBS_ENABLED = "false";
const { ENV } = await import("../env.server");
const { assertTestSessionsAllowed } = await import("./lib/test-session");
try {
	assertTestSessionsAllowed(ENV);
} catch (error) {
	console.error((error as Error).message);
	process.exit(1);
}

const {
	ContractModel,
	ContractOfferModel,
	ContractRunModel,
	ContractTaskModel,
	createDb,
	GameContractMetaModel,
	GameContractRewardModel,
	LawModuleModel,
	mongoose,
	StoreItemModel,
	UserModel,
} = await import("@hype/db");
const { DEMO_PEOPLE, demoSteamId } = await import("./seed-demo/data");

const GOAL = 5;
/** The store item a credits reward is written as (2301, 100 cents each). */
const CREDITS = {
	legacyId: 2301,
	name: "Credits",
	quality: "Mythic",
	type: "Display",
};

async function offerContract(name: string, category: "job" | "side") {
	const law = await LawModuleModel.findOne({ code: "kill" }).lean();
	if (!law) {
		throw new Error("No kill module: seed first");
	}
	const credits =
		(await StoreItemModel.findOne({ legacyId: CREDITS.legacyId }).lean()) ??
		(await StoreItemModel.create(CREDITS));
	const contract = await ContractModel.create({ enabled: true, name });
	await GameContractMetaModel.create({
		author: "Saxton Hale",
		category,
		contractId: contract._id,
		level: 1,
		timeLimitSeconds: 3600,
	});
	await ContractTaskModel.create({
		contractId: contract._id,
		description: "",
		goal: GOAL,
		lawModuleId: law._id,
	});
	await GameContractRewardModel.create({
		contractId: contract._id,
		itemId: credits._id,
		quantity: 20,
	});
	await ContractOfferModel.create({
		contractId: contract._id,
		expiresAt: new Date(Date.now() + 86_400_000),
		slot: 0,
		stockedAt: new Date(),
	});
}

const closeHeld = (userId: Mongoose.Types.ObjectId) =>
	ContractRunModel.updateMany(
		{ status: { $in: ["active", "complete"] }, userId },
		{ $set: { status: "abandoned" } }
	);

/** The running contract to finish: the one called --name, or any. */
async function runningFilter(userId: Mongoose.Types.ObjectId) {
	const running = { status: "active" as const, userId };
	if (!args.name) {
		return running;
	}
	const contract = await ContractModel.findOne({ name: args.name }).lean();
	if (!contract) {
		throw new Error(`No contract is called ${args.name}`);
	}
	return { ...running, contractId: contract._id };
}

let exit = 0;
try {
	await createDb(ENV, { appName: "hype-test-contract" });
	const index = DEMO_PEOPLE.findIndex((p) => p.key === args.user);
	const steamId = index >= 0 ? demoSteamId(index) : args.user;
	const user = await UserModel.findOne({ steamId }).lean();
	const userId = user?._id;
	if (!userId) {
		throw new Error(`No demo user ${args.user}: seed first`);
	}
	if (args.clear) {
		await closeHeld(userId);
	} else if (args.finish) {
		const run = await ContractRunModel.findOneAndUpdate(
			await runningFilter(userId),
			{ $set: { completedAt: new Date(), status: "complete" } }
		).lean();
		if (!run) {
			throw new Error(`${args.user} holds no contract to finish`);
		}
		await ContractTaskModel.updateMany(
			{ runId: run._id },
			{ $set: { progress: GOAL } }
		);
	} else if (args.progress) {
		const run = await ContractRunModel.findOne({
			status: "active",
			userId,
		}).lean();
		if (!run) {
			throw new Error(`${args.user} holds no contract to move on`);
		}
		await ContractTaskModel.updateMany(
			{ runId: run._id },
			{ $set: { progress: Math.min(GOAL, Number(args.progress)) } }
		);
	} else if (args.name) {
		if (!args.keep) {
			await closeHeld(userId);
		}
		await offerContract(args.name, args.kind === "side" ? "side" : "job");
	} else {
		throw new Error("Give --name, --progress, --finish or --clear");
	}
} catch (error) {
	console.error((error as Error).message);
	exit = 1;
} finally {
	await mongoose.disconnect();
}
process.exit(exit);

// Seeds the starting side contracts (./side-contracts-data.ts): the contract,
// its game meta (category "side", stars, a short time limit), task templates
// and rewards. Idempotent by name: a side contract that exists is left as
// staff left it. A contract whose objective module or reward item is missing
// from this database is skipped and reported, never half written.
// `seedSideContractsOnce` (job `seed-side-contracts`) runs it once per
// database, so side contracts need no manual deploy step. The arcade side
// contracts (./arcade-contracts-data.ts, #989) go through it with their own
// marker (job `seed-arcade-contracts`).
import {
	ContractModel,
	ContractTaskModel,
	GameContractMetaModel,
	GameContractRewardModel,
	LawModuleModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { taskFilter } from "../../progression/contract-templates";
import { LEGACY_REWARD_IDS } from "./rewards";
import {
	SIDE_CONTRACT_AUTHOR,
	SIDE_CONTRACTS,
	SIDE_OFFER,
	SIDE_TIME_LIMIT_SECONDS,
	type SideContractSeed,
} from "./side-contracts-data";

type Id = mongoose.Types.ObjectId;

export interface SideSeedReport {
	created: string[];
	/** Contract ids of `created`, in the same order. */
	createdIds: Id[];
	existing: string[];
	/** Name and what this database lacks for it. */
	skipped: { missing: string[]; name: string }[];
}

const DAY_SECONDS = 86_400;

async function lookups(seeds: readonly SideContractSeed[]) {
	const codes = [
		...new Set(seeds.flatMap((c) => c.tasks.map((t) => t.module))),
	];
	const [modules, items] = await Promise.all([
		LawModuleModel.find({ code: { $in: codes } }, { code: 1 }).lean(),
		StoreItemModel.find(
			{ legacyId: { $in: [LEGACY_REWARD_IDS.credits, LEGACY_REWARD_IDS.xp] } },
			{ legacyId: 1 }
		).lean(),
	]);
	return {
		items: new Map(items.map((i) => [Number(i.legacyId), i._id as Id])),
		modules: new Map(modules.map((m) => [String(m.code), m._id as Id])),
	};
}

type Lookups = Awaited<ReturnType<typeof lookups>>;

function rewardRows(seed: SideContractSeed, items: Lookups["items"]) {
	const wanted: [number, number][] = [
		[LEGACY_REWARD_IDS.credits, seed.rewards.credits],
		[LEGACY_REWARD_IDS.xp, seed.rewards.xp],
	];
	return wanted
		.filter(([, quantity]) => quantity > 0)
		.map(([legacyId, quantity]) => ({
			itemId: items.get(legacyId),
			legacyId,
			quantity,
		}));
}

function missingFor(seed: SideContractSeed, found: Lookups): string[] {
	const modules = seed.tasks
		.map((t) => t.module)
		.filter((code) => !found.modules.has(code))
		.map((code) => `LAW module "${code}"`);
	const items = rewardRows(seed, found.items)
		.filter((r) => !r.itemId)
		.map((r) => `reward item ${r.legacyId}`);
	return [...new Set([...modules, ...items])];
}

async function exists(seed: SideContractSeed): Promise<boolean> {
	const named = await ContractModel.find(
		{ name: seed.name },
		{ _id: 1 }
	).lean();
	if (named.length === 0) {
		return false;
	}
	return Boolean(
		await GameContractMetaModel.exists({
			category: "side",
			contractId: { $in: named.map((c) => c._id) },
		})
	);
}

async function create(seed: SideContractSeed, found: Lookups): Promise<Id> {
	const tasks = seed.tasks.map((t) => {
		const input = {
			description: t.description,
			gamemode: "",
			goal: t.goal,
			lawModuleId: String(found.modules.get(t.module)),
			map: t.map ?? "",
			parameters: t.parameters ?? "",
		};
		return { filter: taskFilter(input), input };
	});
	return await withTransaction(async (session) => {
		const [contract] = await ContractModel.create(
			[
				{
					chance: SIDE_OFFER.chance,
					description: seed.description,
					enabled: true,
					expireSeconds: SIDE_OFFER.days * DAY_SECONDS,
					maxQuantity: SIDE_OFFER.copies,
					name: seed.name,
				},
			],
			{ session }
		);
		if (!contract) {
			throw new Error(`seed ${seed.name}: contract insert failed`);
		}
		const contractId = contract._id;
		await GameContractMetaModel.create(
			[
				{
					author: SIDE_CONTRACT_AUTHOR,
					category: "side",
					contractId,
					level: seed.level,
					minLevel: 0,
					scoreGoal: 0,
					timeLimitSeconds: SIDE_TIME_LIMIT_SECONDS,
				},
			],
			{ session }
		);
		await ContractTaskModel.insertMany(
			tasks.map(({ filter, input }) => ({
				contractId,
				data: {
					gamemode: input.gamemode,
					map: input.map,
					parameters: input.parameters,
				},
				description: input.description,
				filter,
				goal: input.goal,
				lawModuleId: input.lawModuleId,
				progress: 0,
			})),
			{ session }
		);
		await GameContractRewardModel.insertMany(
			rewardRows(seed, found.items).map((r) => ({
				contractId,
				itemId: r.itemId,
				quantity: r.quantity,
			})),
			{ session }
		);
		return contractId;
	});
}

/**
 * Creates every starting side contract that is missing, enabled (`seeds`:
 * the starters, or another list such as the arcade contracts).
 */
export async function seedSideContracts(
	seeds: readonly SideContractSeed[] = SIDE_CONTRACTS
): Promise<SideSeedReport> {
	const found = await lookups(seeds);
	const report: SideSeedReport = {
		created: [],
		createdIds: [],
		existing: [],
		skipped: [],
	};
	for (const seed of seeds) {
		// biome-ignore lint/performance/noAwaitInLoops: 12 contracts, one transaction each, in board order
		if (await exists(seed)) {
			report.existing.push(seed.name);
			continue;
		}
		const missing = missingFor(seed, found);
		if (missing.length > 0) {
			report.skipped.push({ missing, name: seed.name });
			continue;
		}
		report.createdIds.push(await create(seed, found));
		report.created.push(seed.name);
	}
	return report;
}

/** `data_migrations` marker of the side contract seed. */
export const SIDE_SEED_MIGRATION_ID = "side-contracts-starter";

interface MigrationMarker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () =>
	mongoose.connection.collection<MigrationMarker>("data_migrations");

/**
 * The side seed as a one-time data migration: a marker once every contract
 * exists, so a side contract staff delete later is never written again. A run
 * that had to skip one leaves no marker and the next run tries again.
 * Null: the marker says it is done.
 */
export async function seedSideContractsOnce(
	seeds: readonly SideContractSeed[] = SIDE_CONTRACTS,
	migrationId = SIDE_SEED_MIGRATION_ID
): Promise<SideSeedReport | null> {
	if (await markers().findOne({ _id: migrationId })) {
		return null;
	}
	const report = await seedSideContracts(seeds);
	if (report.skipped.length === 0) {
		await markers().updateOne(
			{ _id: migrationId },
			{ $setOnInsert: { at: new Date(), changed: report.created.length } },
			{ upsert: true }
		);
	}
	return report;
}

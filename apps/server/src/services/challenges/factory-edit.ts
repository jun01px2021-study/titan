// Editing a campaign contract in the admin (titantf/titan#2089): its text, its
// steps and their order, what they ask and what they pay. Root edits any of
// them, other staff the ones they made. Contracts the server keeps in step
// itself (events, tournaments, mission packs) stay as they are.
//
// A change counts for the players who are on it too: a new goal starts their
// step at zero, a new reward is what they get when they finish it. What a player
// has finished stays finished and is never paid again.
import type {
	FactoryGoal,
	FactoryReward,
	FactorySetDetail,
	FactoryStep,
} from "@hype/contracts/challenge-factory";
import {
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	LawModuleModel,
	type mongoose,
	StoreItemModel,
	UserChallengeModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction } from "../admin/logs";
import { ChallengeError } from "./errors";
import {
	actorOf,
	assertModules,
	goalOf,
	type Staff,
	type StepGoal,
} from "./factory";
import { assertRewardItems, type RewardInput } from "./factory-rewards";
import { cleanItemText, comparePosition, unescapeNewlines } from "./rules";

type Id = mongoose.Types.ObjectId;

export interface EditStepInput {
	description: string;
	/** null: its rules stay, with `points` as the new amounts. */
	goal: StepGoal | null;
	/** Unset: a new step. */
	id?: string;
	name: string;
	opensAfterHours: number | null;
	/** One amount per goal of the step, in order. */
	points: number[];
	rewards: RewardInput[];
}

export interface EditSetInput {
	description: string;
	name: string;
	newPlayersOnly: boolean;
	rewardRequirement: number;
	rewards: RewardInput[];
	steps: EditStepInput[];
	version: string;
}

interface GoalRow {
	lawModuleId?: Id | null;
	map?: string | null;
	name?: string | null;
	parameters?: string | null;
	points: number;
}

interface StepRow extends GoalRow {
	_id: Id;
	completion?: "all" | "any" | null;
	description?: string | null;
	name: string;
	objectives?: GoalRow[] | null;
	opensAfterHours?: number | null;
	position?: number | null;
	stepKey?: string | null;
}

interface RewardRow {
	itemId: Id;
	quantity: number;
}

const invalid = (message: string) =>
	new ChallengeError("INVALID_INPUT", { message });

const versionOf = (set: { updatedAt?: Date | null }) =>
	set.updatedAt ? set.updatedAt.toISOString() : "";

/** The contract and its steps in order, when this staff member may edit it. */
async function editable(staff: Staff, setId: string) {
	const [set, steps] = await Promise.all([
		ChallengeSetModel.findById(setId, {
			authorId: 1,
			description: 1,
			eventId: 1,
			name: 1,
			newPlayersOnly: 1,
			rewardRequirement: 1,
			rewardsFrom: 1,
			tournamentId: 1,
			updatedAt: 1,
		}).lean(),
		ChallengeModel.find(
			{ setId },
			{
				completion: 1,
				description: 1,
				lawModuleId: 1,
				map: 1,
				name: 1,
				objectives: 1,
				opensAfterHours: 1,
				parameters: 1,
				points: 1,
				position: 1,
				stepKey: 1,
			}
		).lean<StepRow[]>(),
	]);
	if (!set) {
		throw new ChallengeError("NOT_FOUND", {
			message: "Campaign contract not found.",
		});
	}
	const own = set.authorId && String(set.authorId) === String(staff.userId);
	if (!(staff.isRoot || own)) {
		throw new ChallengeError("FORBIDDEN", {
			message: "You can only edit campaign contracts you created.",
		});
	}
	if (
		set.eventId ||
		set.tournamentId ||
		set.rewardsFrom ||
		steps.some((step) => step.stepKey)
	) {
		throw invalid(
			"The server keeps this campaign contract up to date itself, so it can't be edited here."
		);
	}
	return { set, steps: steps.sort(comparePosition) };
}

/** The goals of a step: its objectives, or its one module. */
const goalsOf = (step: StepRow): GoalRow[] =>
	step.objectives?.length ? step.objectives : [{ ...step, name: "" }];

function groupRewards<T extends RewardRow>(
	rows: readonly T[],
	key: (row: T) => string
): Map<string, T[]> {
	const out = new Map<string, T[]>();
	for (const row of rows) {
		out.set(key(row), [...(out.get(key(row)) ?? []), row]);
	}
	return out;
}

/** Item cards by id, for the rewards a contract pays now. */
async function rewardCards(rows: readonly RewardRow[]) {
	const items = await StoreItemModel.find(
		{ _id: { $in: rows.map((row) => row.itemId) } },
		{ image: 1, name: 1, quality: 1, type: 1 }
	).lean();
	const byId = new Map(items.map((item) => [String(item._id), item]));
	return ({ itemId, quantity }: RewardRow): FactoryReward => {
		const item = byId.get(String(itemId));
		return {
			image: item?.image ?? "",
			itemId: String(itemId),
			name: cleanItemText(item?.name ?? "Unknown item"),
			quality: item?.quality ?? "",
			quantity,
			type: item?.type ?? "",
		};
	};
}

/** Everything the editor shows. */
export async function challengeSetDetail(
	staff: Staff,
	setId: string
): Promise<FactorySetDetail> {
	const { set, steps } = await editable(staff, setId);
	const stepIds = steps.map((step) => step._id);
	const [bonus, pays, finished, modules] = await Promise.all([
		ChallengeSetRewardModel.find({ setId }, { itemId: 1, quantity: 1 })
			.sort({ _id: 1 })
			.lean(),
		ChallengeRewardModel.find(
			{ challengeId: { $in: stepIds } },
			{ challengeId: 1, itemId: 1, quantity: 1 }
		)
			.sort({ _id: 1 })
			.lean(),
		UserChallengeModel.aggregate<{ _id: Id; players: number }>([
			{ $match: { challengeId: { $in: stepIds }, status: "completed" } },
			{ $group: { _id: "$challengeId", players: { $sum: 1 } } },
		]),
		LawModuleModel.find(
			{
				_id: {
					$in: steps.flatMap((step) =>
						goalsOf(step).flatMap((goal) => goal.lawModuleId ?? [])
					),
				},
			},
			{ code: 1 }
		).lean(),
	]);
	const card = await rewardCards([...bonus, ...pays]);
	const paysByStep = groupRewards(pays, (row) => String(row.challengeId));
	const players = new Map(finished.map((f) => [String(f._id), f.players]));
	const codes = new Map(modules.map((m) => [String(m._id), m.code]));
	const goalView = (goal: GoalRow): FactoryGoal => ({
		code: codes.get(String(goal.lawModuleId)) ?? "",
		lawModuleId: goal.lawModuleId ? String(goal.lawModuleId) : "",
		map: goal.map ?? "",
		name: goal.name ?? "",
		parameters: goal.parameters ?? "",
		points: goal.points,
	});
	return {
		description: unescapeNewlines(set.description ?? ""),
		id: String(set._id),
		isRoot: staff.isRoot,
		name: set.name,
		newPlayersOnly: Boolean(set.newPlayersOnly),
		rewardRequirement: set.rewardRequirement,
		rewards: bonus.map(card),
		steps: steps.map(
			(step): FactoryStep => ({
				completion: step.objectives?.length ? (step.completion ?? "all") : null,
				description: unescapeNewlines(step.description ?? ""),
				finished: players.get(String(step._id)) ?? 0,
				goals: goalsOf(step).map(goalView),
				id: String(step._id),
				name: step.name,
				opensAfterHours: step.opensAfterHours ?? null,
				rewards: (paysByStep.get(String(step._id)) ?? []).map(card),
			})
		),
		version: versionOf(set),
	};
}

const covers = (row: RewardRow, reward: RewardInput) =>
	String(row.itemId) === reward.itemId && row.quantity >= reward.quantity;

/** The picked rewards a place does not pay yet; each one it pays covers one. */
function addedRewards(
	picked: readonly RewardInput[],
	now: readonly RewardRow[]
): RewardInput[] {
	const left = [...now].sort((a, b) => b.quantity - a.quantity);
	return [...picked]
		.sort((a, b) => b.quantity - a.quantity)
		.filter((reward) => {
			const at = left.findIndex((row) => covers(row, reward));
			if (at >= 0) {
				left.splice(at, 1);
			}
			return at < 0;
		});
}

/**
 * The rewards of the form may be picked by this staff member. What a step or
 * the bonus pays already stays allowed there, up to the amount it pays now;
 * root may also move it within the contract.
 */
async function assertRewards(
	staff: Staff,
	input: EditSetInput,
	setId: string,
	stepIds: readonly Id[]
) {
	const [bonus, pays] = await Promise.all([
		ChallengeSetRewardModel.find({ setId }, { itemId: 1, quantity: 1 }).lean(),
		ChallengeRewardModel.find(
			{ challengeId: { $in: stepIds } },
			{ challengeId: 1, itemId: 1, quantity: 1 }
		).lean(),
	]);
	const all = [...bonus, ...pays];
	const byStep = groupRewards(pays, (row) => String(row.challengeId));
	const added = staff.isRoot
		? [input.rewards, ...input.steps.map((step) => step.rewards)]
				.flat()
				.filter((reward) => !all.some((row) => covers(row, reward)))
		: [
				...addedRewards(input.rewards, bonus),
				...input.steps.flatMap((step) =>
					addedRewards(step.rewards, byStep.get(step.id ?? "") ?? [])
				),
			];
	await assertRewardItems(added, { isRoot: staff.isRoot, seasonLooks: true });
}

/** The form fits the steps the contract has. */
function assertSteps(input: EditSetInput, known: ReadonlyMap<string, StepRow>) {
	const ids = input.steps.flatMap((step) => step.id ?? []);
	if (new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) {
		throw new ChallengeError("EDIT_CONFLICT");
	}
	for (const step of input.steps) {
		const row = step.id ? known.get(step.id) : undefined;
		if (!(row || step.goal)) {
			throw invalid(`Pick what the new step "${step.name}" asks for.`);
		}
		if (row && !step.goal && goalsOf(row).length !== step.points.length) {
			throw new ChallengeError("EDIT_CONFLICT");
		}
	}
}

/** Takes the steps out that the form dropped; never one a player finished. */
async function removeSteps(
	steps: readonly StepRow[],
	session: mongoose.ClientSession
) {
	if (steps.length === 0) {
		return;
	}
	const challengeId = { $in: steps.map((step) => step._id) };
	const done = await UserChallengeModel.findOne(
		{ challengeId, status: "completed" },
		{ challengeId: 1 },
		{ session }
	).lean();
	if (done) {
		const name = steps.find(
			(step) => String(step._id) === String(done.challengeId)
		)?.name;
		throw invalid(
			`Players already finished "${name}", so it can't be removed. Change its goal or its reward instead.`
		);
	}
	await ChallengeRewardModel.deleteMany({ challengeId }, { session });
	await UserChallengeModel.deleteMany({ challengeId }, { session });
	await ChallengeModel.deleteMany({ _id: challengeId }, { session });
}

/** The fields of a step whose rules stay: only its amounts can change. */
function keptGoal(row: StepRow, points: readonly number[]) {
	if (!row.objectives?.length) {
		return { points: points[0] ?? row.points };
	}
	return Object.fromEntries(
		points.map((amount, i) => [`objectives.${i}.points`, amount])
	);
}

/** Writes one step at its place in the list; returns its id. */
async function writeStep(
	{ place, setId, staff }: { place: number; setId: Id; staff: Staff },
	step: EditStepInput,
	row: StepRow | undefined,
	session: mongoose.ClientSession
): Promise<Id> {
	const { description, goal, name, opensAfterHours } = step;
	const words = { description, name, position: place };
	const opens = opensAfterHours ? { opensAfterHours } : {};
	if (!row) {
		const now = new Date();
		const [made] = await ChallengeModel.create(
			[
				{
					...(goal && goalOf(goal).fields),
					...words,
					...opens,
					authorId: staff.isRoot ? null : staff.userId,
					authorSteamId: staff.isRoot ? null : staff.steamId,
					publishedAt: now,
					setId,
					unlockAt: now,
				},
			],
			{ session }
		);
		if (!made) {
			throw new Error("insert failed");
		}
		return made._id;
	}
	const fields = goal ? goalOf(goal).fields : keptGoal(row, step.points);
	// A new goal leaves nothing of the old one behind.
	const gone = goal
		? {
				filter: 1,
				task: 1,
				...(goal.objectives
					? { lawModuleId: 1, map: 1, parameters: 1 }
					: { completion: 1, objectives: 1 }),
			}
		: {};
	await ChallengeModel.updateOne(
		{ _id: row._id },
		{
			$set: { ...words, ...opens, ...fields },
			$unset: { ...gone, ...(!opensAfterHours && { opensAfterHours: 1 }) },
		},
		{ session }
	);
	if (goal) {
		await UserChallengeModel.updateMany(
			{ challengeId: row._id, status: { $ne: "completed" } },
			{ $set: { progress: 0 }, $unset: { objectiveProgress: 1 } },
			{ session }
		);
	}
	return row._id;
}

/** Saves the form of the editor: all of it, or nothing. */
export async function saveChallengeSet(
	staff: Staff,
	setId: string,
	input: EditSetInput
): Promise<FactorySetDetail> {
	const { set, steps } = await editable(staff, setId);
	const version = versionOf(set);
	if (version !== input.version) {
		throw new ChallengeError("EDIT_CONFLICT");
	}
	if (!staff.isRoot && input.newPlayersOnly !== Boolean(set.newPlayersOnly)) {
		throw new ChallengeError("FORBIDDEN", {
			message: "Only root can make a contract for new players.",
		});
	}
	const known = new Map(steps.map((step) => [String(step._id), step]));
	assertSteps(input, known);
	await assertModules(
		input.steps.flatMap(({ goal }) => (goal ? goalOf(goal).moduleIds : []))
	);
	await assertRewards(
		staff,
		input,
		setId,
		steps.map((step) => step._id)
	);
	const kept = new Set(input.steps.map((step) => step.id));
	const removed = steps.filter((step) => !kept.has(String(step._id)));
	await withTransaction(async (session) => {
		const { description, name, newPlayersOnly, rewardRequirement } = input;
		const saved = await ChallengeSetModel.updateOne(
			{ _id: set._id, updatedAt: set.updatedAt ?? null },
			{ $set: { description, name, newPlayersOnly, rewardRequirement } },
			{ session }
		);
		if (saved.matchedCount === 0) {
			throw new ChallengeError("EDIT_CONFLICT");
		}
		await removeSteps(removed, session);
		await ChallengeSetRewardModel.deleteMany({ setId: set._id }, { session });
		await ChallengeSetRewardModel.insertMany(
			input.rewards.map((reward) => ({ ...reward, setId: set._id })),
			{ session }
		);
		for (const [place, step] of input.steps.entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction runs one write at a time
			const challengeId = await writeStep(
				{ place, setId: set._id, staff },
				step,
				step.id ? known.get(step.id) : undefined,
				session
			);
			await ChallengeRewardModel.deleteMany({ challengeId }, { session });
			await ChallengeRewardModel.insertMany(
				step.rewards.map((reward) => ({ ...reward, challengeId })),
				{ session }
			);
		}
		const goals = input.steps.filter((step) => step.id && step.goal).length;
		const added = input.steps.filter((step) => !step.id).length;
		await logStaffAction(
			actorOf(staff),
			`edited challenge pack "${name}" (${setId}): ${input.steps.length} steps, ${added} new, ${removed.length} removed, ${goals} with a new goal${newPlayersOnly ? ", for new players only" : ""}`,
			{ session }
		);
	});
	return await challengeSetDetail(staff, setId);
}

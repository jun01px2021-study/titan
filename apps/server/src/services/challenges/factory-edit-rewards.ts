// What a campaign contract pays, and who may change it (titantf/titan#2089).
// Root picks any reward. Other staff keep what root put on their contract where
// it is, and then also the work it is paid for.
import {
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetRewardModel,
	type mongoose,
} from "@hype/db";

import { ChallengeError } from "./errors";
import { assertRewardPlaces, type RewardInput } from "./factory-rewards";

type Id = mongoose.Types.ObjectId;

export interface RewardRow {
	itemId: Id;
	quantity: number;
}

/** The rewards of the editor's form. */
interface RewardForm {
	rewards: RewardInput[];
	steps: { id?: string; rewards: RewardInput[] }[];
}

/** The bonus of a contract, and what each of its steps pays, by step id. */
interface PaidNow {
	bonus: RewardRow[];
	byStep: Map<string, RewardRow[]>;
}

export async function paidNow(
	setId: string,
	stepIds: readonly Id[]
): Promise<PaidNow> {
	const [bonus, pays] = await Promise.all([
		ChallengeSetRewardModel.find({ setId }, { itemId: 1, quantity: 1 })
			.sort({ _id: 1 })
			.lean(),
		ChallengeRewardModel.find(
			{ challengeId: { $in: stepIds } },
			{ challengeId: 1, itemId: 1, quantity: 1 }
		)
			.sort({ _id: 1 })
			.lean(),
	]);
	const byStep = new Map<string, RewardRow[]>();
	for (const row of pays) {
		const id = String(row.challengeId);
		byStep.set(id, [...(byStep.get(id) ?? []), row]);
	}
	return { bonus, byStep };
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

/** The bonus first, then each step. */
const placesOf = (form: RewardForm) => [
	form.rewards,
	...form.steps.map((step) => step.rewards),
];

/**
 * The rewards of the form may be picked by this staff member. What a step or
 * the bonus pays already stays allowed there, up to the amount it pays now;
 * root may also move it within the contract.
 */
export async function assertRewards(
	{ isRoot }: { isRoot: boolean },
	form: RewardForm,
	{ bonus, byStep }: PaidNow
) {
	const now = [
		bonus,
		...form.steps.map(({ id }) => byStep.get(id ?? "") ?? []),
	];
	const all = [bonus, ...byStep.values()].flat();
	const places = placesOf(form).map((picked, i) => {
		const added = isRoot
			? picked.filter((reward) => !all.some((row) => covers(row, reward)))
			: addedRewards(picked, now[i] ?? []);
		// More of an item the place pays already counts with what it pays.
		const items = new Set(added.map((reward) => reward.itemId));
		return picked.filter((reward) => items.has(reward.itemId));
	});
	await assertRewardPlaces(places, { isRoot, seasonLooks: true });
}

/** Refused while one of these rewards is one only root can pick. */
async function assertStaffRewards(places: RewardInput[][]) {
	try {
		await assertRewardPlaces(places, { seasonLooks: true });
	} catch (error) {
		if (!(error instanceof ChallengeError)) {
			throw error;
		}
		throw new ChallengeError("FORBIDDEN", {
			cause: error,
			message:
				"This contract has a reward only root can pick, so its goals, opening hours, steps and bonus rule stay as they are. Take that reward off first, or ask root.",
		});
	}
}

/** Other goals or steps than now: not while the form keeps a reward of root. */
export const assertWorkChange = (form: RewardForm) =>
	assertStaffRewards(placesOf(form));

/** One more step for a contract of this staff member. */
export async function assertStepAdded(
	{ isRoot }: { isRoot: boolean },
	setId: string
) {
	if (isRoot) {
		return;
	}
	const steps = await ChallengeModel.find({ setId }, { _id: 1 }).lean();
	const { bonus, byStep } = await paidNow(
		setId,
		steps.map((step) => step._id)
	);
	await assertStaffRewards(
		[bonus, ...byStep.values()].map((rows) =>
			rows.map(({ itemId, quantity }) => ({ itemId: String(itemId), quantity }))
		)
	);
}

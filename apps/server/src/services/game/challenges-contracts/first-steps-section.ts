// What the game shows of a new player's First steps (titantf/titan#2089), on
// top of a challenge's own fields: which step it is, when it opens and what it
// pays. The plugin puts the current one on the side panel in one line.
import { ChallengeModel } from "@hype/db";
import type { ChallengesSection } from "@hype/game-contract";

import { comparePosition } from "../../challenges/rules";
import { challengeRewards } from "../../challenges/views";
import { type ActiveRow, opensAtOf } from "./active-row";
import { STEP_IN_PLAY } from "./game-fit";

type FirstStep = Pick<
	ChallengesSection["items"][number],
	"firstStep" | "firstSteps" | "opensAt" | "reward" | "task"
>;

/** The steps of each set in play, in order: challenge ids by set id. */
async function stepsOf(setIds: string[]): Promise<Map<string, string[]>> {
	const steps = await ChallengeModel.find(
		{ ...STEP_IN_PLAY, setId: { $in: setIds } },
		{ name: 1, position: 1, setId: 1 }
	).lean();
	const bySet = new Map<string, string[]>();
	for (const step of steps.sort(comparePosition)) {
		const id = String(step.setId);
		bySet.set(id, [...(bySet.get(id) ?? []), String(step._id)]);
	}
	return bySet;
}

/** The extra fields by user challenge id; none for any other challenge. */
export async function firstStepViews(
	rows: readonly ActiveRow[]
): Promise<Map<string, FirstStep>> {
	const out = new Map<string, FirstStep>();
	for (const entry of rows) {
		const opensAt = Math.ceil(opensAtOf(entry) / 1000);
		if (opensAt > 0) {
			out.set(String(entry.row._id), { opensAt });
		}
	}
	const first = rows.filter(({ set }) => set.newPlayersOnly);
	if (first.length === 0) {
		return out;
	}
	const [steps, rewards] = await Promise.all([
		stepsOf([...new Set(first.map(({ set }) => String(set._id)))]),
		challengeRewards(first.map(({ challenge }) => challenge._id)),
	]);
	for (const { challenge, row, set } of first) {
		const list = steps.get(String(set._id)) ?? [];
		const id = String(row._id);
		const pays = rewards.get(String(challenge._id)) ?? [];
		out.set(id, {
			...out.get(id),
			firstStep: list.indexOf(String(challenge._id)) + 1,
			firstSteps: list.length,
			reward: pays.map((r) => r.label).join(", "),
			...(challenge.description && { task: challenge.description }),
		});
	}
	return out;
}

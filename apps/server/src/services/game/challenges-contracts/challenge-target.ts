// What a `challenge:` counter key adds to: `challenge:<userChallengeId>` is a
// challenge with one module, `challenge:<userChallengeId>:<n>` one objective of
// a challenge with several (titantf/titan#248).
import type { mongoose } from "@hype/db";
import type { LawFilter } from "@hype/game-contract";

import type { CounterEntryInput } from "../core/registry";
import { challengeLaw } from "./bot-tasks";
import { isObjectId } from "./caps";
import {
	objectiveGoal,
	objectivesOf,
	type StoredObjective,
	type WithObjectives,
} from "./challenge-objectives";

/** What a key is read from: one of the player's active challenges. */
interface TargetRow {
	challenge: StoredObjective & WithObjectives & { description?: string | null };
	row: { _id: mongoose.Types.ObjectId };
}

interface CounterTarget<R> {
	/** LAW module code. */
	code: string;
	filter: () => LawFilter;
	goal: number;
	/** The challenge's place in the snapshot. */
	i: number;
	/** The objective's place in the challenge; null with one module. */
	n: number | null;
	r: R;
}

const INDEX = /^\d$/;

/** A reader of counter keys; undefined for one that names nothing of `rows`. */
export function targetsOf<R extends TargetRow>(
	rows: readonly R[],
	modules: ReadonlyMap<string, string>
) {
	const byId = new Map(rows.map((r, i) => [String(r.row._id), { i, r }]));
	return ({ parts }: CounterEntryInput): CounterTarget<R> | undefined => {
		const [id, at] = parts;
		const found = isObjectId(id) ? byId.get(id) : undefined;
		if (!found) {
			return;
		}
		const { challenge } = found.r;
		const codeOf = (law: Pick<StoredObjective, "lawModuleId">) =>
			modules.get(String(law.lawModuleId)) ?? "";
		const objectives = objectivesOf(challenge);
		if (objectives.length === 0) {
			const code = codeOf(challenge);
			return parts.length === 1
				? {
						...found,
						code,
						filter: () => challengeLaw(challenge, code).filter,
						goal: Math.max(0, Math.floor(challenge.points)),
						n: null,
					}
				: undefined;
		}
		const n = at !== undefined && INDEX.test(at) ? Number(at) : -1;
		const objective = parts.length === 2 ? objectives[n] : undefined;
		if (!objective) {
			return;
		}
		const code = codeOf(objective);
		return {
			...found,
			code,
			filter: () => challengeLaw(objective, code).filter,
			goal: objectiveGoal(objective),
			n,
		};
	};
}

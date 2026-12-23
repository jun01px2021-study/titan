// One-off for titantf/titan#1773: a pack pays its bonus once per player (the
// `bonusSetIds` mark, ./set-bonus.ts). Players who got the bonus before that
// mark existed, while a step of the pack was on hold, get the mark here, so
// the step can come back without paying them again. Players who had not got it
// (they finished the rest while a held step still blocked the pack, before
// 0aa24aad was live) get no mark: the returning step pays them.
// Reads progress rows, never writes them. Run by src/scripts/held-steps.ts.
import {
	ChallengeModel,
	ChallengeSetModel,
	ChallengeUserStateModel,
	GameEventModel,
	LedgerEntryModel,
	mongoose,
	UserChallengeModel,
} from "@hype/db";

import { STEP_ON_HOLD } from "./game-fit";
import { HELD_STEP_BACKUPS } from "./held-step-rules";
import { setBonusReached } from "./set-bonus";

const CHUNK = 500;
const BONUS_REASONS = [
	"game:challenges.setCompleted",
	"site:challenges.setCompleted",
];

/** A finished step of one player; 0: no time was recorded (old rows). */
export interface DoneStep {
	at: number;
	held: boolean;
}

/**
 * Did a player with these finished steps get the bonus, by the rule of the
 * time? Until `since` (the moment 0aa24aad was live) a step on hold counted
 * like any other; from then on it is left out.
 */
export function gotBonus(
	done: readonly DoneStep[],
	pack: { held: number; requirement: number; total: number },
	since: number
): boolean {
	const steps = done.toSorted((a, b) => a.at - b.at);
	let all = 0;
	let inPlay = 0;
	for (const { at, held } of steps) {
		all += 1;
		inPlay += held ? 0 : 1;
		const paid =
			at < since
				? setBonusReached(pack.requirement, all, pack.total)
				: setBonusReached(pack.requirement, inPlay, pack.total - pack.held);
		if (paid) {
			return true;
		}
	}
	return false;
}

/**
 * Players of `times` (user id -> times of their finished steps) with a pack
 * bonus in the ledger from the very event that finished one of the steps:
 * proof for an event that was sent before `since` and handled after it.
 */
async function paidByLedger(
	times: ReadonlyMap<string, ReadonlySet<number>>
): Promise<string[]> {
	const ids = [...times.keys()].map((id) => new mongoose.Types.ObjectId(id));
	const paid = new Set<string>();
	for (let i = 0; i < ids.length; i += CHUNK) {
		// biome-ignore lint/performance/noAwaitInLoops: a one-off, in chunks
		const lines = await LedgerEntryModel.find(
			{
				reason: { $in: BONUS_REASONS },
				refType: "GameEvent",
				userId: { $in: ids.slice(i, i + CHUNK) },
			},
			{ refId: 1, userId: 1 }
		).lean();
		const events = await GameEventModel.find(
			{
				_id: {
					$in: lines.flatMap(({ refId }) =>
						refId && mongoose.isValidObjectId(refId)
							? [new mongoose.Types.ObjectId(refId)]
							: []
					),
				},
			},
			{ occurredAt: 1 }
		).lean();
		const at = new Map(
			events.map((e) => [String(e._id), e.occurredAt.getTime()])
		);
		for (const line of lines) {
			const user = String(line.userId);
			const time = at.get(String(line.refId));
			if (time !== undefined && times.get(user)?.has(time)) {
				paid.add(user);
			}
		}
	}
	return [...paid];
}

export interface PackMarks {
	/** Players with every step in play done and no sign of a paid bonus. */
	finishedUnpaid: number;
	name: string;
	/** Players who got the bonus and have no mark yet. */
	toMark: number;
	written: number;
}

/**
 * Marks to add for every pack with a step on hold, or with `apply` adds them.
 * Safe to run again. `since`: when 0aa24aad was live on every API process.
 */
export async function markPaidBonuses(
	since: Date,
	apply: boolean
): Promise<PackMarks[]> {
	const heldSteps = await ChallengeModel.find(STEP_ON_HOLD, {
		setId: 1,
	}).lean();
	const held = new Set(heldSteps.map((step) => String(step._id)));
	const packs = await ChallengeSetModel.find(
		{
			_id: { $in: heldSteps.map((step) => step.setId) },
			rewardRequirement: { $gte: 0 },
		},
		{ name: 1, rewardRequirement: 1 }
	).lean();
	const out: PackMarks[] = [];
	for (const pack of packs) {
		// biome-ignore lint/performance/noAwaitInLoops: a one-off, one pack at a time
		out.push(await markPack(pack, held, since.getTime(), apply));
	}
	return out;
}

async function markPack(
	pack: {
		_id: mongoose.Types.ObjectId;
		name: string;
		rewardRequirement: number;
	},
	held: ReadonlySet<string>,
	since: number,
	apply: boolean
): Promise<PackMarks> {
	const [steps, rows, marked] = await Promise.all([
		ChallengeModel.find({ setId: pack._id }, { _id: 1 }).lean(),
		UserChallengeModel.find(
			{ setId: pack._id, status: "completed" },
			{ challengeId: 1, completedAt: 1, userId: 1 }
		).lean(),
		ChallengeUserStateModel.find(
			{ $or: [{ bonusSetIds: pack._id }, { plusSetIds: pack._id }] },
			{ userId: 1 }
		).lean(),
	]);
	const ids = new Set(steps.map((step) => String(step._id)));
	const has = new Set(marked.map((state) => String(state.userId)));
	const size = {
		held: steps.filter((step) => held.has(String(step._id))).length,
		requirement: pack.rewardRequirement,
		total: steps.length,
	};
	const byUser = new Map<string, DoneStep[]>();
	for (const row of rows) {
		const user = String(row.userId);
		const step = String(row.challengeId);
		if (ids.has(step) && !has.has(user)) {
			const done = byUser.get(user) ?? [];
			done.push({ at: row.completedAt?.getTime() ?? 0, held: held.has(step) });
			byUser.set(user, done);
		}
	}
	const paid: string[] = [];
	const rest = new Map<string, Set<number>>();
	for (const [user, done] of byUser) {
		if (gotBonus(done, size, since)) {
			paid.push(user);
		} else {
			rest.set(user, new Set(done.map((step) => step.at)));
		}
	}
	const proven = await paidByLedger(rest);
	const sure = new Set(proven);
	const need = size.requirement || size.total - size.held;
	const finishedUnpaid = [...rest.keys()].filter((user) => {
		const inPlay = (byUser.get(user) ?? []).filter((step) => !step.held);
		return !sure.has(user) && inPlay.length >= need;
	}).length;
	paid.push(...proven);
	const written = apply && paid.length > 0 ? await addMarks(pack._id, paid) : 0;
	return { finishedUnpaid, name: pack.name, toMark: paid.length, written };
}

/** Notes who gets the mark (to undo it by hand), then adds it. */
async function addMarks(
	setId: mongoose.Types.ObjectId,
	users: readonly string[]
): Promise<number> {
	const ids = users.map((user) => new mongoose.Types.ObjectId(user));
	await mongoose.connection.collection(HELD_STEP_BACKUPS).insertOne({
		at: new Date(),
		coll: "challenge_user_states",
		docId: setId,
		markedUserIds: ids,
	});
	let written = 0;
	for (let i = 0; i < ids.length; i += CHUNK) {
		// biome-ignore lint/performance/noAwaitInLoops: a one-off, in chunks
		const done = await ChallengeUserStateModel.bulkWrite(
			ids.slice(i, i + CHUNK).map((userId) => ({
				updateOne: {
					filter: { userId },
					update: { $addToSet: { bonusSetIds: setId } },
					upsert: true,
				},
			})),
			{ ordered: false }
		);
		written += done.modifiedCount + done.upsertedCount;
	}
	return written;
}

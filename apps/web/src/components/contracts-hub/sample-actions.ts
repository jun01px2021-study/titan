// What the server would do to the sample hub: take a contract off the board,
// claim, pin, drop, report, and
// a slice of play so progress, estimates and timers can be tried by hand.
import { DAY } from "@hype/contracts/contract-time";
import { displayState, fractionDone } from "./hub-model";
import { heldContract, holdingWords } from "./take-words";
import type { ContractsHub, HubContract } from "./types";

const patch = (
	hub: ContractsHub,
	ids: readonly string[],
	change: (c: HubContract) => HubContract
): ContractsHub => ({
	...hub,
	contracts: hub.contracts.map((c) => (ids.includes(c.id) ? change(c) : c)),
});

/** Ready contracts become claimed. Anything else is left alone. */
export const claim = (
	hub: ContractsHub,
	ids: readonly string[],
	nowIso: string
): ContractsHub =>
	patch(hub, ids, (c) =>
		c.status === "complete"
			? { ...c, claimedAt: nowIso, pinned: false, status: "rewarded" }
			: c
	);

/**
 * An offered job, side or class contract starts running now, one at a time
 * (the server keeps the board card while copies are left; the sample uses
 * its only copy).
 */
export function take(
	hub: ContractsHub,
	id: string,
	nowMs: number
): { error: string | null; hub: ContractsHub } {
	const holding = heldContract(hub.contracts);
	if (holding) {
		return { error: holdingWords(holding), hub };
	}
	const card = hub.contracts.find((c) => c.id === id);
	if (card?.status !== "offered") {
		return { error: "This contract is no longer on the Contract market.", hub };
	}
	const deadline =
		nowMs +
		(card.timeLimitSeconds === null ? DAY : card.timeLimitSeconds * 1000);
	const next = patch(hub, [id], (c) => ({
		...c,
		deadline: new Date(deadline).toISOString(),
		dropFeeCents: c.kind === "side" ? 0 : c.lateFeeCents,
		graceEndsAt: new Date(deadline + 2 * DAY).toISOString(),
		lockedReason: null,
		offerEndsAt: null,
		playedSeconds: 0,
		startedAt: new Date(nowMs).toISOString(),
		status: "active",
	}));
	return {
		error: null,
		hub:
			card.kind === "side"
				? { ...next, side: { ...next.side, today: next.side.today + 1 } }
				: next,
	};
}

export const pin = (
	hub: ContractsHub,
	id: string,
	pinned: boolean
): ContractsHub => patch(hub, [id], (c) => ({ ...c, pinned }));

/** A dropped contract ends unpaid. Challenge packs cannot be dropped. */
export const drop = (hub: ContractsHub, id: string): ContractsHub =>
	patch(hub, [id], (c) =>
		c.status === "active" && c.kind !== "challenge"
			? { ...c, pinned: false, status: "abandoned" }
			: c
	);

export const report = (hub: ContractsHub, id: string): ContractsHub =>
	patch(hub, [id], (c) =>
		c.reportedByMe ? c : { ...c, reportedByMe: true, reports: c.reports + 1 }
	);

function advance(c: HubContract, seconds: number, nowIso: string): HubContract {
	const tasks = c.tasks.map((t) =>
		c.mode === "score"
			? t
			: {
					...t,
					progress: Math.min(t.goal, t.progress + Math.ceil(t.goal * 0.15)),
				}
	);
	const next: HubContract = {
		...c,
		lastProgressAt: nowIso,
		playedSeconds: c.playedSeconds === null ? null : c.playedSeconds + seconds,
		score:
			c.mode === "score"
				? Math.min(c.scoreGoal, c.score + Math.ceil(c.scoreGoal * 0.15))
				: c.score,
		tasks,
	};
	if (fractionDone(next) < 1) {
		return next;
	}
	// Quests and challenge packs pay out on their own; contracts wait to be
	// claimed.
	return c.kind === "quest" || c.kind === "challenge"
		? { ...next, claimedAt: nowIso, completedAt: nowIso, status: "rewarded" }
		: { ...next, completedAt: nowIso, status: "complete" };
}

/** `seconds` of play: every running contract moves about 15% further. */
export function play(
	hub: ContractsHub,
	seconds: number,
	nowMs: number
): ContractsHub {
	const nowIso = new Date(nowMs).toISOString();
	return {
		...hub,
		contracts: hub.contracts.map((c) => {
			const state = displayState(c, nowMs);
			return state === "active" || state === "late"
				? advance(c, seconds, nowIso)
				: c;
		}),
		syncedAt: nowIso,
	};
}

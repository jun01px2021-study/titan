// The parts of the board page (#1667): the contract the player holds on top,
// then what the open tab has to take and what is finished. Pure, so the split
// can be tested without the page.
import { applyHubView } from "@hype/contracts/contracts-hub-filter";
import type { HubFacets, HubView } from "@hype/contracts/contracts-hub-view";

import { untilLabel } from "@/components/merchants/merchant-events";

import { type DisplayState, displayState } from "./hub-model";
import { onBoard } from "./hub-tabs";
import type { ContractsHub, HubContract } from "./types";

const HELD: readonly DisplayState[] = ["active", "late", "ready"];
const WAITING: readonly DisplayState[] = ["offered", "locked"];

const isHeld = (c: HubContract, nowMs: number): boolean =>
	onBoard(c.kind) && HELD.includes(displayState(c, nowMs));

/**
 * The board contracts the player holds, of every tab: finished ones that wait
 * for their claim, and the running ones.
 */
export function heldContracts(
	contracts: readonly HubContract[],
	nowMs: number
): { ready: HubContract[]; running: HubContract[] } {
	const held = contracts.filter((c) => isHeld(c, nowMs));
	const ready = held.filter((c) => displayState(c, nowMs) === "ready");
	return { ready, running: held.filter((c) => !ready.includes(c)) };
}

const finishedAt = (c: HubContract): number =>
	Date.parse(c.claimedAt ?? c.completedAt ?? c.deadline ?? "") || 0;

export interface BoardParts {
	/** On offer, and locked ones that say what unlocks them. */
	available: HubContract[];
	/** Claimed, dropped and timed out, the newest first. */
	completed: HubContract[];
	facets: HubFacets;
	/** Contracts the tab has to take before any filter. */
	stock: HubContract[];
}

/** An offer that ran out while the page was open: nobody took it, it is gone. */
const isGone = (c: HubContract, nowMs: number): boolean =>
	c.status === "offered" && displayState(c, nowMs) === "ended";

/**
 * One board tab cut into its parts, after the player's filters. What the
 * player holds is in the panel on top, so it is in neither part.
 */
export function boardParts(
	hub: ContractsHub,
	view: HubView,
	nowMs: number
): BoardParts {
	const rest = hub.contracts.filter(
		(c) => !(isHeld(c, nowMs) || isGone(c, nowMs))
	);
	const { facets, ids } = applyHubView(rest, { ...view, status: [] }, nowMs);
	const byId = new Map(rest.map((c) => [c.id, c]));
	const shown = ids.flatMap((id) => byId.get(id) ?? []);
	const waits = (c: HubContract) => WAITING.includes(displayState(c, nowMs));
	return {
		available: shown.filter(waits),
		completed: shown
			.filter((c) => !waits(c))
			.sort((a, b) => finishedAt(b) - finishedAt(a)),
		facets,
		stock: rest.filter(waits),
	};
}

/**
 * The time limit of what is on offer, in words: "12 hours", or "1 hour to 3
 * days" when the contracts differ. Null when nothing here has a limit.
 */
export function limitWords(contracts: readonly HubContract[]): string | null {
	const limits = contracts.flatMap((c) =>
		c.timeLimitSeconds === null ? [] : [c.timeLimitSeconds * 1000]
	);
	if (limits.length === 0) {
		return null;
	}
	const least = untilLabel(Math.min(...limits));
	const most = untilLabel(Math.max(...limits));
	return least === most ? most : `${least} to ${most}`;
}

export interface EventProgress {
	done: number;
	goal: number;
	/** Closing the message closes this one; the next event shows again. */
	id: string;
	/** What it pays: the item, else the event's own name. */
	reward: string;
}

/** The rule of a contract that counts finished contracts (event packs). */
const TURN_IN = "contract_turnin";

/** The running event that finished contracts count toward, if there is one. */
export function eventProgress(
	contracts: readonly HubContract[],
	nowMs: number
): EventProgress | null {
	for (const c of contracts) {
		if (c.kind !== "challenge" || displayState(c, nowMs) !== "active") {
			continue;
		}
		const task = c.tasks.find(
			(t) => t.rule.module === TURN_IN && t.progress < t.goal
		);
		if (task) {
			const prize = c.rewards.find((reward) => reward.item)?.item;
			return {
				done: task.progress,
				goal: task.goal,
				id: `${c.id}:${task.id}`,
				reward: prize?.name ?? c.name,
			};
		}
	}
	return null;
}

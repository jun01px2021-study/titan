// The parts of a board tab (#1667): what the player holds there, then what
// there is to take and what is finished. Pure, so the split can be tested
// without the page.
import { applyHubView } from "@hype/contracts/contracts-hub-filter";
import type { HubFacets, HubView } from "@hype/contracts/contracts-hub-view";

import { untilLabel } from "@/components/merchants/merchant-events";

import { type DisplayState, displayState } from "./hub-model";
import {
	type BigTab,
	BOARD_TABS,
	guildContracts,
	onBoard,
	scopeHub,
} from "./hub-tabs";
import type { ContractsHub, HubContract } from "./types";

const HELD: readonly DisplayState[] = ["active", "late", "ready"];
const WAITING: readonly DisplayState[] = ["offered", "locked"];

export const isHeld = (c: HubContract, nowMs: number): boolean =>
	onBoard(c.kind) && HELD.includes(displayState(c, nowMs));

const isReady = (c: HubContract, nowMs: number): boolean =>
	isHeld(c, nowMs) && displayState(c, nowMs) === "ready";

/** How many finished contracts wait for their claim on each big tab. */
export function claimCounts(
	hub: ContractsHub,
	nowMs: number
): Record<BigTab, number> {
	const count = (list: readonly HubContract[]) =>
		list.filter((c) => isReady(c, nowMs)).length;
	const counts = {
		elite: 0,
		guild: count(guildContracts(hub)),
		market: 0,
		side: 0,
	};
	for (const tab of BOARD_TABS) {
		counts[tab] = count(scopeHub(hub, tab).contracts);
	}
	return counts;
}

/**
 * The guild contracts the Guild tab lists under this week's picks: the one the
 * player holds when no picked card shows it (picked in another week, or the
 * player left the guild), and the finished ones, the newest first.
 */
export function guildRuns(
	hub: ContractsHub,
	picked: readonly string[],
	nowMs: number
): { completed: HubContract[]; held: HubContract[] } {
	const runs = guildContracts(hub).filter(
		(c) => c.status !== "offered" && c.status !== "locked"
	);
	return {
		completed: runs
			.filter((c) => !isHeld(c, nowMs))
			.sort((a, b) => finishedAt(b) - finishedAt(a)),
		held: runs.filter(
			(c) => isHeld(c, nowMs) && !picked.includes(c.guildContractId ?? "")
		),
	};
}

const finishedAt = (c: HubContract): number =>
	Date.parse(c.claimedAt ?? c.completedAt ?? c.deadline ?? "") || 0;

export interface BoardParts {
	/** On offer, and locked ones that say what unlocks them. */
	available: HubContract[];
	/** Claimed, dropped and timed out, the newest first. */
	completed: HubContract[];
	facets: HubFacets;
	/** What the player holds here, whatever the filters: finished ones first. */
	held: HubContract[];
	/** Contracts the tab has to take before any filter. */
	stock: HubContract[];
}

/** An offer that ran out while the page was open: nobody took it, it is gone. */
const isGone = (c: HubContract, nowMs: number): boolean =>
	c.status === "offered" && displayState(c, nowMs) === "ended";

/**
 * One board tab cut into its parts, after the player's filters. A filter is
 * about finding a contract to take, so it never hides the one that runs.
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
	const held = hub.contracts.filter((c) => isHeld(c, nowMs));
	const byId = new Map(rest.map((c) => [c.id, c]));
	const shown = ids.flatMap((id) => byId.get(id) ?? []);
	const waits = (c: HubContract) => WAITING.includes(displayState(c, nowMs));
	return {
		available: shown.filter(waits),
		completed: shown
			.filter((c) => !waits(c))
			.sort((a, b) => finishedAt(b) - finishedAt(a)),
		facets,
		held: [
			...held.filter((c) => isReady(c, nowMs)),
			...held.filter((c) => !isReady(c, nowMs)),
		],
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

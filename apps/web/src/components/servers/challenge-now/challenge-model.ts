/**
 * "Challenge now" on the website (#1894), the parts without a page: whether a
 * button shows, what a contract asks for, the lines the bar shows and the news
 * a change brings. Pure (bun-tested).
 */
import type {
	ChallengeState,
	ChallengeTargets,
} from "@hype/contracts/challenge-now";
import {
	type PlaceFilter,
	type PlaceTarget,
	placesOnMap,
	ruleTarget,
	targetKey,
} from "@hype/contracts/law-fit";

import type { PingReadings } from "@/lib/ping/use-pings";

import { pingPointOf } from "../browser-model";
import { clock } from "../queue/queue-model";

/** In line, on the way or ready: the page keeps asking. */
export const isAsked = (state: ChallengeState | null | undefined): boolean =>
	state?.state === "waiting" ||
	state?.state === "changing" ||
	state?.state === "ready";

/** Is this what the player asked for? */
export const isAskedFor = (
	state: ChallengeState | null | undefined,
	target: PlaceTarget
): boolean =>
	isAsked(state) &&
	Boolean(state?.target) &&
	targetKey(state?.target as PlaceTarget) === targetKey(target);

/** Can one of our servers run it? Without one there is no button. */
export const canChallenge = (
	targets: ChallengeTargets | undefined,
	target: PlaceTarget
): boolean =>
	Boolean(targets?.on) &&
	(targets?.places ?? []).some(({ maps, modes }) =>
		maps.some(
			(map) =>
				placesOnMap(target, map, modes, targets?.missions[map.toLowerCase()])
					.length > 0
		)
	);

interface Task {
	goal: number;
	progress: number;
	rule: { filter?: PlaceFilter | null };
}

/**
 * Where the next open task of a contract counts, when it asks for a certain
 * map, mission or mode and a server can run it. Every task of a score contract
 * stays open.
 */
export function contractTarget(
	{ mode, tasks }: { mode: string; tasks: readonly Task[] },
	targets: ChallengeTargets | undefined
): PlaceTarget | null {
	for (const { goal, progress, rule } of tasks) {
		const target =
			mode === "score" || progress < goal ? ruleTarget(rule.filter) : null;
		if (target && canChallenge(targets, target)) {
			return target;
		}
	}
	return null;
}

/** Every ping point of the servers, once. */
export const pingPoints = (targets: ChallengeTargets | undefined): string[] => [
	...new Set(
		(targets?.servers ?? []).flatMap(
			(server) => pingPointOf(server)?.target ?? []
		)
	),
];

/** The player's ping in ms by server id, where it is known. */
export function pingsOf(
	targets: ChallengeTargets | undefined,
	readings: PingReadings
): Record<string, number> {
	const out: Record<string, number> = {};
	for (const server of targets?.servers ?? []) {
		const reading = readings.get(pingPointOf(server)?.target ?? "");
		const good = reading?.status === "measuring" ? reading.last : reading;
		if (good && "ms" in good) {
			out[server.id] = Math.min(5000, Math.max(0, Math.round(good.ms)));
		}
	}
	return out;
}

export interface BarWords {
	line: string;
	title: string;
}

/** The bar while the player waits; `waited` in ms since the press. */
export function waitingWords(state: ChallengeState, waited: number): BarWords {
	if (state.state === "changing") {
		return {
			line: `Loading ${state.map} · about a minute · ${clock(waited)}`,
			title: `${state.server} gets ready for ${state.title}`,
		};
	}
	return {
		line:
			state.line > 1
				? `No free server. You are number ${state.line} in line · ${clock(waited)}`
				: `No free server. You get the next one · ${clock(waited)}`,
		title: `In line for ${state.title}`,
	};
}

/** The bar once a request ended without a game; null: there is none. */
export function endedWords(state: ChallengeState): BarWords | null {
	if (state.state === "failed") {
		return {
			line: "Our servers could not load it. Try again in a few minutes.",
			title: `${state.title} did not start`,
		};
	}
	if (state.state === "expired") {
		return {
			line: "You did not join in time.",
			title: `${state.match?.server ?? "Your server"} is free again`,
		};
	}
	return null;
}

export interface ChallengeNews {
	description: string;
	title: string;
}

/** What to tell the player when the answer changed; null: nothing. */
export function challengeNews(
	before: ChallengeState | undefined,
	state: ChallengeState
): ChallengeNews | null {
	if (state.state === "arrived" && state.match && !isAsked(before)) {
		return {
			description: `${state.title} is on there right now.`,
			title: `You are on ${state.match.server} already`,
		};
	}
	if (
		before?.state === "ready" &&
		before.match &&
		isAsked(state) &&
		state.match?.id !== before.match.id
	) {
		return {
			description:
				state.state === "waiting"
					? "You get the next free one."
					: `You go to ${state.server} instead.`,
			title: `${before.match.server} is not free any more`,
		};
	}
	return null;
}

// The board of the sample player for each state of the page (#1667): what is
// on offer, the contract they hold, what they finished and an event that
// counts finished contracts.
import { DAY, HOUR, MINUTE } from "@hype/contracts/contract-time";

import { finished, jobs, sideAndClass } from "./sample-contracts";
import { BLANK, credits, task, xp } from "./sample-parts";
import type { HubContract } from "./types";

type At = (offset: number) => string;

export const BOARD_STATES = ["none", "taken", "ready", "sold-out"] as const;
export type BoardState = (typeof BOARD_STATES)[number];

/** A contract as it hangs on the board, before anyone took it. */
export const offer = (c: HubContract, at: At, hours: number): HubContract => ({
	...c,
	completedAt: null,
	deadline: null,
	dropFeeCents: null,
	graceEndsAt: null,
	lastProgressAt: null,
	offerEndsAt: at(14 * HOUR),
	pinned: false,
	playedSeconds: null,
	score: 0,
	startedAt: null,
	status: "offered",
	tasks: c.tasks.map((t) => ({ ...t, progress: 0 })),
	timeLimitSeconds: hours * 3600,
});

function sides(at: At): HubContract[] {
	const base = {
		...BLANK,
		kind: "side" as const,
		level: 1,
		offerEndsAt: at(2 * HOUR),
		status: "offered" as const,
		timeLimitSeconds: 3 * 3600,
	};
	return [
		{
			...base,
			id: "side-carts",
			name: "One Last Push",
			rewards: [credits(400), xp(150)],
			tasks: [task("push_payload", 0, 200)],
		},
		{
			...base,
			id: "side-doctor",
			name: "Doctor's Orders",
			rewards: [credits(450), xp(200)],
			tasks: [task("heal", 0, 2500, { self: { classes: ["medic"] } })],
		},
	];
}

/** "2 of 5": an event whose contract counts the contracts a player finishes. */
function turnIn(at: At): HubContract {
	return {
		...BLANK,
		deadline: at(9 * DAY),
		description: "Finish five contracts while the event runs.",
		id: "pack-turn-in",
		kind: "challenge",
		name: "Smissmas Turn-In",
		rewards: [xp(5000)],
		tasks: [task("contract_turnin", 2, 5)],
	};
}

const DONE_JOBS = [
	{ hours: 28, id: "done-lines", name: "Behind Enemy Lines" },
	{ hours: 52, id: "done-bridge", name: "Bridge Toll" },
];

function done(at: At): HubContract[] {
	const [first] = finished(at);
	const more = first
		? DONE_JOBS.map(({ hours, id, name }) => ({
				...first,
				claimedAt: at(-hours * HOUR),
				completedAt: at(-hours * HOUR - 5 * MINUTE),
				id,
				name,
			}))
		: [];
	return [...finished(at), ...more];
}

export function sampleBoard(at: At, state: BoardState): HubContract[] {
	const [cart, medic, night, scrap] = jobs(at);
	const [, giant, decade] = sideAndClass(at);
	const held = { none: null, ready: medic, "sold-out": null, taken: cart }[
		state
	];
	const market = [cart, medic, night, scrap].flatMap((job) =>
		job && job !== held && state !== "sold-out" ? [offer(job, at, 12)] : []
	);
	return [
		...(held ? [held] : []),
		...market,
		...sides(at),
		...(giant ? [offer(giant, at, 30 * 24)] : []),
		...(decade ? [decade] : []),
		turnIn(at),
		...done(at),
	];
}

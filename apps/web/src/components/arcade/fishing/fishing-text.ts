/**
 * The words and shapes of The Old Pond's page, worked out from the server's
 * state. Pure, so the tests can read them.
 */
import type { FishingRecord, FishingState } from "@hype/contracts/fishing";
import {
	FISHING_CATCHES,
	type FishingCatch,
	type FishingCatchId,
} from "@hype/contracts/fishing-catches";
import { REEL, type ReelState } from "@hype/contracts/fishing-reel";
import { sellable } from "@hype/contracts/fishing-rules";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const SPACES = /\s/g;

export type PondLight = "dawn" | "day" | "dusk" | "night";

/** The light over the pond. It keeps the clock the catches bite by (UTC). */
export function pondLight(ms: number): PondLight {
	const hour = new Date(ms).getUTCHours();
	if (hour < 5 || hour >= 21) {
		return "night";
	}
	if (hour < 8) {
		return "dawn";
	}
	return hour < 17 ? "day" : "dusk";
}

/** "5 PM to 10 PM" in the player's zone, or "All day". */
export function hoursText(thing: FishingCatch, now: number, zone: string) {
	if (!thing.hours) {
		return "All day";
	}
	const midnight = Math.floor(now / DAY_MS) * DAY_MS;
	const clock = new Intl.DateTimeFormat("en-US", {
		hour: "numeric",
		minute: "2-digit",
		timeZone: zone,
	});
	const [from, to] = thing.hours.map((hour) =>
		// Some browsers put a narrow space before AM and PM.
		clock
			.format(midnight + hour * HOUR_MS)
			.replace(":00", "")
			.replace(SPACES, " ")
	);
	return `${from} to ${to}`;
}

export type Miss = "early" | "late" | "lost" | "slipped" | "snapped" | "tired";

/** Why the hook came up empty, and what to do better. */
export const MISS_TEXT: Record<Miss, { hint: string; title: string }> = {
	early: {
		hint: "Small nibbles do not count. Wait until the float is under.",
		title: "Too early",
	},
	late: {
		hint: "It ate the bait and left. Strike as soon as the float goes under.",
		title: "Too late",
	},
	lost: {
		hint: "That line is not in the water any more. Cast again.",
		title: "The line is gone",
	},
	slipped: {
		hint: "The line hung slack and the hook fell out. Reel in while it rests.",
		title: "It slipped off",
	},
	snapped: {
		hint: "The line was too tight. Let go when it runs.",
		title: "The line snapped",
	},
	tired: {
		hint: "It held out longer than you did. Reel in whenever it rests.",
		title: "It got away",
	},
};

/** From here on the line is close to snapping. */
const TIGHT = 72;
const SLACK = 12;

/** What to do now, in the fight. */
export function reelCue(state: ReelState): {
	text: string;
	tone: "good" | "run" | "slack" | "tight";
} {
	if (state.tension >= TIGHT) {
		return { text: "Too tight! Let go!", tone: "tight" };
	}
	if (state.running && state.tension > SLACK) {
		return { text: "It runs. Let go!", tone: "run" };
	}
	if (state.tension <= SLACK) {
		return { text: "Too slack! Reel in!", tone: "slack" };
	}
	return { text: "It rests. Reel in!", tone: "good" };
}

/** Where the line, the rod and the float are, in percent of the scene. */
export function lineShape(
	state: Pick<ReelState, "line" | "tension">,
	/** The float is under, so the line goes straight into the water. */
	under = false
) {
	const out = Math.min(
		REEL.lineMax / REEL.line,
		Math.max(0, state.line / REEL.line)
	);
	const tight = Math.min(1, state.tension / REEL.snap);
	const x = 49 + 8 * out;
	const y = 87 - 29 * out;
	const tip = { x: 47 + tight * 2, y: 47 + tight * 9 };
	const sag = (1 - tight) * 9;
	const round = (value: number) => Number(value.toFixed(2));
	const top = under ? y : y - 5;
	return {
		float: { x: round(x), y: round(y) },
		line: `M${round(tip.x)} ${round(tip.y)}Q${round((tip.x + x) / 2)} ${round((tip.y + top) / 2 + sag)} ${round(x)} ${round(top)}`,
		rod: `M42 100Q42.5 ${round(62 + tight * 2)} ${round(tip.x)} ${round(tip.y)}`,
		/** Things far out are smaller. */
		size: round(1.35 - 0.4 * out),
	};
}

export type BookRow = FishingCatch & {
	id: FishingCatchId;
	record: FishingRecord | null;
};

/** Every page of the catch book, with the player's record of it. */
export const bookRows = (book: readonly FishingRecord[]): BookRow[] =>
	FISHING_CATCHES.map((thing) => ({
		...thing,
		record: book.find(({ catchId }) => catchId === thing.id) ?? null,
	}));

/** What selling the whole basket does, with the week's limit in it. */
export function sellPlan(state: Pick<FishingState, "basket" | "week">) {
	const { capCents, paidCents } = state.week;
	const { cents, items } = sellable(
		state.basket,
		Math.max(0, capCents - paidCents)
	);
	return {
		cents,
		fits: new Set(items.map(({ id }) => id)),
		/** Some of the basket has to wait for the next week. */
		waits: items.length < state.basket.length,
	};
}

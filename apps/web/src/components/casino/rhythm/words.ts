// The words of Hold the Beat (#210).
import type { RhythmPlayed } from "@hype/contracts/rhythm";
import {
	RHYTHM_EXACT_MS,
	RHYTHM_PAYING_ROUNDS,
	RHYTHM_PAYS,
	rhythmPercent,
} from "@hype/contracts/rhythm-rules";

/** 943 is "94.3%", 900 is "90%". */
export const scoreText = (score: number): string => `${score / 10}%`;

/** -12 is "12 ms early". */
export function offsetText(offset: number): string {
	if (offset === 0) {
		return "exact";
	}
	return `${Math.abs(offset)} ms ${offset < 0 ? "early" : "late"}`;
}

const PAY_WORDS: Record<number, string> = {
	50: "Half back",
	100: "Your stake back",
	125: "1.25 times",
	150: "1.5 times",
};

/** What each score pays, the best first. */
export const PAY_ROWS = [
	...RHYTHM_PAYS.map(({ percent, score }) => ({
		from: `${scoreText(score)} or more`,
		pays: PAY_WORDS[percent] ?? `${percent}%`,
		score,
	})),
	{ from: "Less", pays: "Nothing", score: 0 },
];

/** Why a round paid what it did, or null when the score says it all. */
export function reasonText(round: RhythmPlayed): string | null {
	if (round.outcome === "timeout") {
		return "No result arrived in time, so the coins are lost.";
	}
	if (round.outcome === "returned") {
		return "The round was ended for you and your coins were given back.";
	}
	if (rhythmPercent(round.score) <= 100) {
		return null;
	}
	if (round.tooExact) {
		return `Most hits were within ${RHYTHM_EXACT_MS} ms of each other. No person can hold that, so the round pays the stake back at most.`;
	}
	return round.capped
		? `You already had ${RHYTHM_PAYING_ROUNDS} rounds with a profit today, so this one pays the stake back.`
		: null;
}

export function payingText(paying: number): string {
	if (paying === 0) {
		return "No more profit today: rounds pay the stake back at most until midnight UTC.";
	}
	return `${paying} of ${RHYTHM_PAYING_ROUNDS} rounds with a profit left today.`;
}

/** 4015 is "4.0 s". */
export const secondsText = (at: number): string =>
	`${(at / 1000).toFixed(1)} s`;

export const hitText = (offset: number | null): string =>
	offset === null ? "missed" : offsetText(offset);

/** The line of a round in a list. */
export function roundText(round: RhythmPlayed): string {
	if (round.outcome === "timeout") {
		return "Not finished in time";
	}
	if (round.outcome === "returned") {
		return "Ended without a result, coins given back";
	}
	const { extra, good, missed, perfect, score } = round;
	return `${scoreText(score)}: ${perfect} perfect, ${good} good, ${missed} missed, ${extra} extra`;
}

/** Why a round in a list paid less than its score, or null. */
export function noteText(round: RhythmPlayed): string | null {
	if (round.tooExact) {
		return "Too exact";
	}
	return round.capped ? "No profit left that day" : null;
}

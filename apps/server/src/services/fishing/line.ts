// The line in the water: cast it, wait for the bite, strike.
//
// The server rolls what bites, when, how heavy it is and how it fights as the
// line goes in, and keeps it to itself: the page learns of the bite when it
// happens and of the fight when the strike hooked. A strike is judged by the
// server's clock alone. Every one ends the wait: too early or too late and the
// line is out of the water, so there is no second try on the same bite.
import type {
	FishingBiteResult,
	FishingCastResult,
	FishingStrikeResult,
} from "@hype/contracts/fishing";
import { catchesAt } from "@hype/contracts/fishing-catches";
import {
	FISHING_RULES,
	judgeStrike,
	rollGrams,
	rollPull,
} from "@hype/contracts/fishing-rules";
import { mongoose } from "@hype/db";
import { pickWeighted, randomFloat, randomInt } from "@hype/db/lib/fair";

import { isDraining, onDrain } from "../../lib/drain";
import { toObjectId } from "../farm/plot";
import { FISHING_ERRORS } from "./errors";
import {
	type FishingLine,
	type FishingOptions,
	fishingTx,
	liveLine,
	namedLine,
	peekAngler,
	saveAngler,
} from "./store";

/** The dice; tests load them. */
export interface FishingRng {
	/** In [0, 1). */
	float: () => number;
	/** Whole, from `min` up to but not `max`. */
	int: (min: number, max: number) => number;
}

const RNG: FishingRng = { float: randomFloat, int: randomInt };
const SEEDS = 2 ** 32;

/** Everything about the next bite, rolled as the line goes in. */
export function rollLine(
	now: Date,
	calm: boolean,
	rng: FishingRng
): FishingLine {
	const thing = pickWeighted(
		catchesAt(now.getUTCHours()),
		({ odds }) => odds,
		rng.float()
	);
	const wait = rng.int(FISHING_RULES.biteMinMs, FISHING_RULES.biteMaxMs + 1);
	return {
		_id: new mongoose.Types.ObjectId(),
		biteAt: new Date(now.getTime() + wait),
		calm,
		catchId: thing.id,
		grams: rollGrams(thing, rng.float(), rng.float()),
		pull: rollPull(thing, rng.float()),
		seed: rng.int(0, SEEDS),
		struckAt: null,
	};
}

/**
 * Casts the line. A player has one, whatever the tabs and devices: while it is
 * out another cast is refused, unless the player asks to cut it.
 */
export const castLine = (
	userId: string,
	order: { calm: boolean; cut: boolean },
	options: FishingOptions & { rng?: FishingRng } = {}
): Promise<FishingCastResult> =>
	fishingTx(userId, options, async ({ now, session }, angler) => {
		if (liveLine(angler, now) && !order.cut) {
			throw FISHING_ERRORS.lineOut();
		}
		if (angler.basket.length >= FISHING_RULES.basket) {
			throw FISHING_ERRORS.basketFull();
		}
		const line = rollLine(now, order.calm, options.rng ?? RNG);
		await saveAngler(angler, { line }, session);
		return { calm: line.calm, line: line._id.toHexString() };
	});

/** Waits `ms`; ends sooner when the page is gone or the server shuts down. */
const waitFor = (ms: number, signal?: AbortSignal): Promise<void> =>
	new Promise((resolve) => {
		if (ms <= 0 || signal?.aborted || isDraining()) {
			resolve();
			return;
		}
		const done = () => {
			clearTimeout(timer);
			signal?.removeEventListener("abort", done);
			offDrain();
			resolve();
		};
		const timer = setTimeout(done, ms);
		const offDrain = onDrain(done);
		signal?.addEventListener("abort", done, { once: true });
	});

/**
 * Answers when the float goes under, and not before: the wait is the only thing
 * that tells the page. `bite: false` means the answer came for another reason
 * (a shutdown); the page asks again.
 */
export async function awaitBite(
	userId: string,
	lineId: string,
	signal?: AbortSignal
): Promise<FishingBiteResult> {
	const id = toObjectId(userId);
	const line = namedLine(await peekAngler(id), lineId, new Date());
	if (line.struckAt) {
		throw FISHING_ERRORS.noLine();
	}
	await waitFor(line.biteAt.getTime() - Date.now(), signal);
	if (Date.now() < line.biteAt.getTime()) {
		return { bite: false };
	}
	// Another tab may have cut or struck it meanwhile.
	const after = (await peekAngler(id)).line;
	if (!after?._id.equals(line._id) || after.struckAt) {
		throw FISHING_ERRORS.noLine();
	}
	return { bite: true };
}

/** One strike per line. Only a hook tells the page how the catch will fight. */
export const strikeLine = (
	userId: string,
	lineId: string,
	options: FishingOptions = {}
): Promise<FishingStrikeResult> =>
	fishingTx(userId, options, async ({ now, session }, angler) => {
		const { line } = angler;
		if (!line || line._id.toHexString() !== lineId || line.struckAt) {
			throw FISHING_ERRORS.noLine();
		}
		const result = judgeStrike(line.biteAt.getTime(), now.getTime(), line.calm);
		if (result !== "hooked") {
			await saveAngler(angler, { line: null }, session);
			return { reel: null, result };
		}
		await saveAngler(angler, { line: { ...line, struckAt: now } }, session);
		const { calm, pull, seed } = line;
		return { reel: { calm, pull, seed }, result };
	});

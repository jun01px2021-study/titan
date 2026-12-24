// The end of a fight: the server plays it again from what the player pressed,
// and only a fight that lands puts the catch in the basket. One transaction
// takes the line out, so a line lands once however often the page asks.
import type { FishingReelResult } from "@hype/contracts/fishing";
import { FISHING_CATCHES, fishingCatch } from "@hype/contracts/fishing-catches";
import {
	REEL_TICK_MS,
	type ReelEnd,
	reelReplay,
} from "@hype/contracts/fishing-reel";
import { catchCents, FISHING_RULES } from "@hype/contracts/fishing-rules";

import { grantArcadePlay } from "../arcade/play-reward";
import { toObjectId } from "../farm/plot";
import { ensureGrant, ensureTitleDefinition } from "../titles/grants";
import { FISHING_ERRORS } from "./errors";
import { noteBest } from "./leaderboard";
import {
	type BasketItem,
	type BookRecord,
	type FishingCtx,
	type FishingLine,
	type FishingOptions,
	fishingState,
	fishingTx,
	namedLine,
	peekAngler,
	saveAngler,
} from "./store";

/** For a full catch book. */
export const FISHING_TITLE = {
	color: "#4fb3a5",
	key: "event.fishing",
	text: "Old Angler",
} as const;

const CATCHES = FISHING_CATCHES.length;

/** How the fight ended, or an error for one no hand and no clock allows. */
function fightEnd(
	line: FishingLine,
	toggles: readonly number[],
	now: Date
): ReelEnd {
	if (!line.struckAt) {
		throw FISHING_ERRORS.noLine();
	}
	const fight = reelReplay(line, toggles);
	const spent = now.getTime() - line.struckAt.getTime();
	if (
		!fight?.end ||
		fight.tick * REEL_TICK_MS > spent + FISHING_RULES.reelGraceMs
	) {
		throw FISHING_ERRORS.reelRefused();
	}
	return fight.end;
}

/** The book with this catch written in. */
function written(
	book: readonly BookRecord[],
	{ catchId, grams }: BasketItem,
	now: Date
): { best: boolean; book: BookRecord[]; first: boolean } {
	const known = book.find((record) => record.catchId === catchId);
	if (!known) {
		const record = { best: grams, catchId, count: 1, firstAt: now };
		return { best: true, book: [...book, record], first: true };
	}
	const next = {
		...known,
		best: Math.max(known.best, grams),
		count: known.count + 1,
	};
	return {
		best: grams > known.best,
		book: book.map((record) => (record === known ? next : record)),
		first: false,
	};
}

/** The small bonus for the first of a kind, and the title for the last. */
async function firstReward(
	{ now, session, userId }: FishingCtx,
	item: BasketItem,
	bookFull: boolean
) {
	const ref = { id: item._id, type: "FishingCatch" };
	const play = await grantArcadePlay(
		userId,
		{ action: "first", game: "fishing", ref },
		{ now, session }
	);
	if (bookFull) {
		await ensureGrant({
			key: FISHING_TITLE.key,
			session,
			source: "fishing",
			userId,
		});
	}
	return play;
}

/**
 * Ends the fight on `lineId` with the ticks the button changed on. A fight that
 * could not have happened is refused and changes nothing.
 */
export async function reelIn(
	userId: string,
	order: { line: string; toggles: readonly number[] },
	options: FishingOptions = {}
): Promise<FishingReelResult> {
	// The title's item is made outside the transaction, once for everybody.
	if ((await peekAngler(toObjectId(userId))).book.length === CATCHES - 1) {
		await ensureTitleDefinition(FISHING_TITLE);
	}
	return fishingTx(userId, options, async (ctx, angler) => {
		const { now, session } = ctx;
		const line = namedLine(angler, order.line, now);
		const end = fightEnd(line, order.toggles, now);
		if (end !== "landed") {
			const lost = await saveAngler(angler, { line: null }, session);
			return {
				best: false,
				bookFull: false,
				end,
				first: false,
				item: null,
				play: null,
				state: await fishingState(lost, now, session),
			};
		}
		const { _id, catchId, grams } = line;
		const cents = catchCents(fishingCatch(catchId), grams);
		const item: BasketItem = { _id, catchId, cents, grams };
		const { best, book, first } = written(angler.book, item, now);
		const after = await saveAngler(
			angler,
			{ basket: [...angler.basket, item], book, line: null },
			session
		);
		await noteBest(ctx, item);
		const bookFull = first && book.length === CATCHES;
		return {
			best,
			bookFull,
			end,
			first,
			item: { catchId, cents, grams, id: _id.toHexString() },
			play: first ? await firstReward(ctx, item, bookFull) : null,
			state: await fishingState(after, now, session),
		};
	});
}

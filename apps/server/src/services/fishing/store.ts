// A player's place at the pond: load it, change it in one transaction, write it
// once, and show it without a word about what is on the line.
//
// Every write matches the version that was read. In a transaction a second
// writer meets a write conflict, which `withTransaction` runs again from the
// start; so all tabs and devices of a player share one line and one basket.
import { farmWeekState } from "@hype/contracts/farm-catalog";
import type { FishingState } from "@hype/contracts/fishing";
import type { FishingCatchId } from "@hype/contracts/fishing-catches";
import {
	FISHING_RULES,
	reelOpenMs,
	strikeWindow,
} from "@hype/contracts/fishing-rules";
import { FishingModel, type mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { type ObjectId, type Session, toObjectId } from "../farm/plot";
import { paidThisWeek } from "../farm/weekly-pay";
import { FISHING_ERRORS } from "./errors";

type Oid = mongoose.Types.ObjectId;

export interface FishingLine {
	_id: Oid;
	biteAt: Date;
	calm: boolean;
	catchId: FishingCatchId;
	grams: number;
	pull: number;
	seed: number;
	struckAt: Date | null;
}

export interface BasketItem {
	_id: Oid;
	catchId: FishingCatchId;
	cents: number;
	grams: number;
}

export interface BookRecord {
	best: number;
	catchId: FishingCatchId;
	count: number;
	firstAt: Date;
}

export interface Angler {
	_id?: Oid;
	basket: BasketItem[];
	book: BookRecord[];
	line: FishingLine | null;
	userId: ObjectId;
	v: number;
}

export interface FishingOptions {
	now?: Date;
}

export interface FishingCtx {
	now: Date;
	session: Session;
	userId: ObjectId;
}

/** What a player who never cast has; nothing is written for a look. */
const newAngler = (userId: ObjectId): Angler => ({
	basket: [],
	book: [],
	line: null,
	userId,
	v: 0,
});

export async function peekAngler(
	userId: ObjectId,
	session?: Session
): Promise<Angler> {
	const row = await FishingModel.findOne(
		{ userId },
		{},
		session ? { session } : {}
	).lean<Angler>();
	return row ?? newAngler(userId);
}

/** Runs one action at the pond, as of the moment its request came in. */
export const fishingTx = <T>(
	userId: string,
	options: FishingOptions,
	run: (ctx: FishingCtx, angler: Angler) => Promise<T>
): Promise<T> => {
	const now = options.now ?? new Date();
	const id = toObjectId(userId);
	return withTransaction(async (session: Session) =>
		run({ now, session, userId: id }, await peekAngler(id, session))
	);
};

/**
 * Writes the changed fields, only while nobody else wrote since `angler` was
 * read. A first write creates the row: `userId` is unique, so of two first
 * writes one wins and the other runs again.
 */
export async function saveAngler(
	angler: Angler,
	change: Partial<Pick<Angler, "basket" | "book" | "line">>,
	session: Session
): Promise<Angler> {
	const next = { ...angler, ...change, v: angler.v + 1 };
	if (!angler._id) {
		const { _id, ...fields } = next;
		const [created] = await FishingModel.create([fields], { session });
		if (!created) {
			throw FISHING_ERRORS.busy();
		}
		return { ...next, _id: created._id };
	}
	const saved = await FishingModel.updateOne(
		{ _id: angler._id, v: angler.v },
		{ $inc: { v: 1 }, $set: change },
		{ session }
	);
	if (saved.modifiedCount !== 1) {
		throw FISHING_ERRORS.busy();
	}
	return next;
}

/** When a line that nobody answers is over by itself. */
const lineEnds = (line: FishingLine): number =>
	line.struckAt
		? line.struckAt.getTime() + reelOpenMs(line.calm)
		: line.biteAt.getTime() +
			strikeWindow(line.calm) +
			FISHING_RULES.reelGraceMs;

/** The line still in the water at `now`, or null. */
export const liveLine = ({ line }: Angler, now: Date): FishingLine | null =>
	line && now.getTime() <= lineEnds(line) ? line : null;

/** The line `lineId` names, or an error when it is not in the water. */
export function namedLine(
	angler: Angler,
	lineId: string,
	now: Date
): FishingLine {
	const line = liveLine(angler, now);
	if (!line || line._id.toHexString() !== lineId) {
		throw FISHING_ERRORS.noLine();
	}
	return line;
}

const itemView = ({ _id, catchId, cents, grams }: BasketItem) => ({
	catchId,
	cents,
	grams,
	id: _id.toHexString(),
});

/** The pond as its player may see it at `now`. */
export async function fishingState(
	angler: Angler,
	now: Date,
	session?: Session
): Promise<FishingState> {
	const line = liveLine(angler, now);
	return {
		basket: angler.basket.map(itemView),
		book: angler.book.map(({ best, catchId, count, firstAt }) => ({
			best,
			catchId,
			count,
			firstAt: firstAt.toISOString(),
		})),
		line: line && {
			calm: line.calm,
			id: line._id.toHexString(),
			stage: line.struckAt ? "hooked" : "waiting",
		},
		now: now.toISOString(),
		week: farmWeekState(await paidThisWeek(angler.userId, now, session), now),
	};
}

/** The player's basket, book and line. Looking writes nothing. */
export async function getPond(
	userId: string,
	options: FishingOptions = {}
): Promise<FishingState> {
	const now = options.now ?? new Date();
	return fishingState(await peekAngler(toObjectId(userId)), now);
}

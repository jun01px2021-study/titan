// What goes to the chat of every game server (#163), and in which order. The
// event that writes the activity post puts the line on the waiting list in
// the same transaction, with the same payload: ./global-line-sender.ts sends
// it, in one short sentence (./global-line-words.ts).
import { GUILD_DROP_MIN_QUALITY } from "@hype/contracts/guild-social";
import { qualityRankOf } from "@hype/contracts/item-history";
import { GlobalLineModel, type mongoose, type PostKind } from "@hype/db";

import type { SystemPayloads } from "./system-posts";

/** A line that could not go out for this long is old news: it is dropped. */
export const LINE_MAX_AGE_MS = 10 * 60_000;

/** Levels below this are the player's own news. */
const TOP_LEVEL = 100;
/** Months of Titan+ bought at once that every server hears about. */
const PLUS_MONTHS = 3;

type Kind = keyof SystemPayloads & PostKind;

/** The rank of a kind of line: the highest goes first, null is not sent. */
type Rank<K extends Kind> = (payload: SystemPayloads[K]) => number | null;

/** Kinds that are not here stay in the activity feed. */
const RANK: { readonly [K in Kind]?: Rank<K> } = {
	battlepass_done: () => 55,
	big_purchase: () => 30,
	coinflip_win: () => 60,
	guild_founded: () => 50,
	jackpot_win: () => 65,
	legend_defeated: () => 90,
	level_up: ({ level }) => (level >= TOP_LEVEL ? 45 : null),
	marriage: () => 70,
	plus_donation: ({ months }) => (months >= PLUS_MONTHS ? 30 : null),
	// Legendary and rarer: 40, and 5 more for each quality above it.
	rare_drop: ({ items }) => {
		const best = Math.max(
			...items.map(({ quality }) => qualityRankOf(quality))
		);
		const above = best - qualityRankOf(GUILD_DROP_MIN_QUALITY);
		return above >= 0 ? 40 + 5 * above : null;
	},
	rebirth: () => 80,
	safe_unlocked: () => 65,
	season_top: () => 100,
	tournament_top: () => 100,
	unusual_drop: () => 85,
	weapon_kept: () => 75,
};

/** The payload a line keeps. What was paid in real money is never on it. */
function linePayload(kind: Kind, payload: unknown): unknown {
	return kind === "plus_donation"
		? { months: (payload as SystemPayloads["plus_donation"]).months }
		: payload;
}

export interface LineOptions<K extends Kind> {
	/** When it happened; now when left out. */
	at?: Date;
	/** Joins a line of the same player and kind that still waits. */
	merge?: (previous: Partial<SystemPayloads[K]>) => SystemPayloads[K];
	/** Other players the line names. */
	others?: readonly string[];
	/**
	 * The game server that said it in its own chat already. Only moments with
	 * the same one join: every other server still hears of each once.
	 */
	saidOn?: mongoose.Types.ObjectId | null | undefined;
	session?: mongoose.ClientSession | null | undefined;
	/** The player it is about. */
	steamId?: string | undefined;
}

/**
 * Put a moment on the waiting list, in the transaction of the event. A kind
 * that is not for every server, or one from too long ago, does nothing.
 */
export async function queueGlobalLine<K extends Kind>(
	kind: K,
	payload: SystemPayloads[K],
	{
		at = new Date(),
		merge,
		others,
		saidOn = null,
		session,
		steamId,
	}: LineOptions<K> = {}
): Promise<void> {
	const rankOf = RANK[kind] as Rank<K> | undefined;
	const rank = rankOf?.(payload) ?? null;
	if (rank === null || at.getTime() < Date.now() - LINE_MAX_AGE_MS) {
		return;
	}
	const waiting = steamId
		? await GlobalLineModel.findOne({ kind, saidOn, sentAt: null, steamId })
				.session(session ?? null)
				.lean()
		: null;
	if (waiting) {
		const joined =
			merge?.(waiting.payload as Partial<SystemPayloads[K]>) ?? payload;
		const updated = await GlobalLineModel.updateOne(
			{ _id: waiting._id, sentAt: null },
			{
				$max: { at, rank },
				$set: { payload: linePayload(kind, joined) },
			},
			{ session: session ?? undefined }
		);
		if (updated.matchedCount === 1) {
			return;
		}
	}
	await GlobalLineModel.create(
		[
			{
				at,
				kind,
				payload: linePayload(kind, payload),
				rank,
				...(others?.length ? { others: [...others] } : {}),
				...(saidOn ? { saidOn } : {}),
				...(steamId ? { steamId } : {}),
			},
		],
		{ session: session ?? undefined }
	);
}

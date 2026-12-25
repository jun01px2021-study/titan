// Keeps The Hunt (#387) going, once a minute: it puts a card that was used up
// back into play, takes a card off a server that does not answer, and hides
// the next card on a server with players. Every write says what it expects to
// find, so a repeated run or two at once change nothing twice.
import {
	HuntCardModel,
	HuntModel,
	ItemHistoryModel,
	mongoose,
	ServerLiveModel,
} from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";

import { canHide } from "./clues";
import {
	backInPlay,
	cardsOf,
	closePlacement,
	type HuntCardDoc,
	type HuntDoc,
	type HuntPlacement,
	type Id,
	MINUTE_MS,
	nextCard,
	runningHunt,
} from "./hunts";
import { type LiveRow, liveServers, peopleOn } from "./servers";

/** A server has this long to say that the card is out. */
const CONFIRM_MS = 5 * MINUTE_MS;
/** A server that did not ask for this long is gone, or changes its map. */
const SILENT_MS = 3 * MINUTE_MS;
/** A card on a server without players moves on after this long. */
const EMPTY_MS = 30 * MINUTE_MS;

export interface HuntTendStats {
	closed: number;
	hidden: number;
	/** Used up cards that are to find again. */
	returned: number;
}

/**
 * A card whose copy is gone for good (sold back to the shop, deleted) can be
 * found again. Without this nobody could ever hold all nine.
 */
async function returnUsedUp(
	cards: readonly HuntCardDoc[],
	now: Date
): Promise<number> {
	const found = cards.filter((row) => typeof row.serial === "number");
	let returned = 0;
	for (const card of found) {
		// biome-ignore lint/performance/noAwaitInLoops: nine cards at most, one indexed read each
		const last = await ItemHistoryModel.findOne(
			{ serial: card.serial },
			{ location: 1 }
		)
			.sort({ seq: -1 })
			.lean<{ location?: string }>();
		if (last?.location !== "gone") {
			continue;
		}
		const res = await HuntCardModel.updateOne(
			{ _id: card._id, serial: card.serial },
			{ $set: backInPlay(now) }
		);
		returned += res.modifiedCount;
	}
	return returned;
}

/** Should the card leave the server it is on? */
async function placeIsOver(place: HuntPlacement, now: Date): Promise<boolean> {
	const age = (at: Date) => now.getTime() - at.getTime();
	if (!place.confirmedAt && age(place.placedAt) > CONFIRM_MS) {
		return true;
	}
	if (age(place.seenAt ?? place.placedAt) > SILENT_MS) {
		return true;
	}
	if (age(place.placedAt) <= EMPTY_MS) {
		return false;
	}
	const live = await ServerLiveModel.findOne(
		{ serverId: place.serverId },
		{ players: 1, serverId: 1 }
	).lean<LiveRow>();
	return peopleOn(live) === 0;
}

/** Servers of ours with players on a map that can have a card. */
async function openServers(
	now: Date
): Promise<{ map: string; serverId: Id }[]> {
	return (await liveServers(now)).flatMap((row) =>
		peopleOn(row) > 0 && canHide(row.map ?? "")
			? [{ map: row.map ?? "", serverId: row.serverId }]
			: []
	);
}

/** Hide `card` on a random server, not the one it was on last if there is another. */
async function hide(
	hunt: HuntDoc,
	card: HuntCardDoc,
	now: Date
): Promise<boolean> {
	const open = await openServers(now);
	const other = open.filter(
		(row) => String(row.serverId) !== String(card.lastServerId)
	);
	const pool = other.length > 0 ? other : open;
	const pick = pool[pool.length > 1 ? randomInt(0, pool.length) : 0];
	if (!pick) {
		return false;
	}
	// Staff may have ended the hunt since it was read. A card that is hidden a
	// moment too late does no harm: servers only get cards of the running hunt.
	const on = await HuntModel.exists({ _id: hunt._id, state: "running" });
	if (!on) {
		return false;
	}
	const res = await HuntCardModel.updateOne(
		{ _id: card._id, foundBy: null, placement: null },
		{
			$set: {
				lastServerId: pick.serverId,
				placement: {
					area: null,
					confirmedAt: null,
					id: new mongoose.Types.ObjectId().toHexString(),
					map: pick.map,
					placedAt: now,
					seenAt: null,
					serverId: pick.serverId,
				},
			},
		}
	);
	return res.modifiedCount > 0;
}

/** One round of the minute job. Does nothing while no hunt runs. */
export async function tendHunt(now: Date = new Date()): Promise<HuntTendStats> {
	const stats: HuntTendStats = { closed: 0, hidden: 0, returned: 0 };
	const hunt = await runningHunt();
	if (!hunt) {
		return stats;
	}
	stats.returned = await returnUsedUp(await cardsOf(hunt._id), now);
	const card = nextCard(await cardsOf(hunt._id));
	if (!card) {
		return stats;
	}
	if (card.placement) {
		if (!(await placeIsOver(card.placement, now))) {
			return stats;
		}
		stats.closed = (await closePlacement(card._id, card.placement.id)) ? 1 : 0;
		// Found in this very moment: the next run looks at the next card.
		if (stats.closed === 0) {
			return stats;
		}
	}
	if (hunt.nextAt && hunt.nextAt > now) {
		return stats;
	}
	stats.hidden = (await hide(hunt, card, now)) ? 1 : 0;
	return stats;
}

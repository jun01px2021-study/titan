// The time of a hunt is up (#2027): the player with the most cards wins, and
// of two with as many the one who had that many first. A card counts the way
// it does for the nine (./hunts.ts): in the inventory, not wrapped. When
// nobody holds one, nobody wins and the prize is the first of the queue again.
import {
	HUNT_SETTINGS_KEY,
	HuntModel,
	HuntSettingsModel,
	InventoryItemModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction } from "../admin/logs";
import { bannedAmong } from "../core/bans";
import { NOT_WRAPPED } from "../inventory/wrapped";
import {
	cardsOf,
	HUNT_ACTOR,
	type HuntCardDoc,
	type HuntDoc,
	type Id,
} from "./hunts";
import { clearPlacements, type HuntWinner, winHunt } from "./win";

type Session = mongoose.ClientSession;

interface Hand extends HuntWinner {
	/** When they got the last of these cards. */
	since: number;
}

/** Who holds how many cards, the best hand first. */
async function hands(
	cards: readonly HuntCardDoc[],
	session: Session
): Promise<Hand[]> {
	const found = cards.flatMap(({ serial, ...card }) =>
		typeof serial === "number" ? [{ ...card, serial }] : []
	);
	const rows = await InventoryItemModel.find(
		{
			itemId: { $in: found.map((card) => card.itemId) },
			serial: { $in: found.map((card) => card.serial) },
			...NOT_WRAPPED,
		},
		{ itemId: 1, serial: 1, steamId: 1, userId: 1 },
		{ session }
	).lean<{ itemId: Id; serial: number; steamId?: string; userId: Id }[]>();
	const byUser = new Map<string, Hand>();
	for (const card of found) {
		const row = rows.find(
			(one) => one.serial === card.serial && one.itemId.equals(card.itemId)
		);
		if (!row) {
			continue;
		}
		const { watch } = card;
		const got = watch?.holder.equals(row.userId) ? watch.gotAt : card.foundAt;
		const key = String(row.userId);
		const hand = byUser.get(key) ?? {
			cards: 0,
			since: 0,
			steamId: row.steamId ?? "",
			userId: row.userId,
		};
		hand.cards += 1;
		hand.since = Math.max(hand.since, got?.getTime() ?? 0);
		byUser.set(key, hand);
	}
	return [...byUser.values()].sort(
		(a, b) =>
			b.cards - a.cards ||
			a.since - b.since ||
			String(a.userId).localeCompare(String(b.userId))
	);
}

/** The best hand of somebody who is not banned. */
async function bestHand(
	cards: readonly HuntCardDoc[],
	now: Date,
	session: Session
): Promise<HuntWinner | null> {
	const all = await hands(cards, session);
	const banned = await bannedAmong(all, now, session);
	const best = all.find((_, index) => !banned[index]);
	if (!best) {
		return null;
	}
	const { cards: count, userId } = best;
	if (best.steamId) {
		return { cards: count, steamId: best.steamId, userId };
	}
	const profile = await ProfileModel.findOne(
		{ userId },
		{ steamId: 1 },
		{ session }
	).lean<{ steamId: string }>();
	if (!profile) {
		throw new Error("the best player of a hunt has no profile");
	}
	return { cards: count, steamId: profile.steamId, userId };
}

/** The prize nobody won is the first of the queue again. */
async function keepPrize(prizeItemId: Id, session: Session): Promise<void> {
	const key = HUNT_SETTINGS_KEY;
	await HuntSettingsModel.updateOne(
		{ key },
		{ $pull: { queue: prizeItemId } },
		{ session, upsert: true }
	);
	await HuntSettingsModel.updateOne(
		{ key },
		{ $push: { queue: { $each: [prizeItemId], $position: 0 } } },
		{ session }
	);
}

/** Ends the running hunt when its time is up; what happened, else null. */
export async function endDueHunt(
	now: Date = new Date()
): Promise<{ number: number; result: "over" | "won" } | null> {
	const due = {
		endsAt: { $lte: now, $ne: null },
		state: "running" as const,
	};
	if (!(await HuntModel.exists(due))) {
		return null;
	}
	return await withTransaction(async (session) => {
		const hunt = await HuntModel.findOne(due, null, {
			session,
		}).lean<HuntDoc>();
		if (!hunt) {
			return null;
		}
		const { name, number, prizeItemId } = hunt;
		const best = await bestHand(await cardsOf(hunt._id, session), now, session);
		if (best) {
			const winner = await winHunt(hunt, best, now, session);
			if (!winner) {
				return null;
			}
			await logStaffAction(
				HUNT_ACTOR,
				`ended hunt ${number}, ${name}: its time was up and ${winner} won with ${best.cards} cards`,
				{ session }
			);
			return { number, result: "won" as const };
		}
		const res = await HuntModel.updateOne(
			{ _id: hunt._id, state: "running" },
			{ $set: { endedAt: now, nextAt: null, state: "over" } },
			{ session }
		);
		if (res.modifiedCount === 0) {
			return null;
		}
		await clearPlacements(hunt._id, session);
		if (prizeItemId) {
			await keepPrize(prizeItemId, session);
		}
		await logStaffAction(
			HUNT_ACTOR,
			`ended hunt ${number}, ${name}: its time was up and nobody held a card`,
			{ session }
		);
		return { number, result: "over" as const };
	});
}

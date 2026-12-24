// The Hunt (#387) as the game servers see it: which card this server hides
// now, the news lines, and the two events. A card has one copy: the claim is
// one conditional write in the transaction that gives the item, so of two
// players at once one gets it and the other is told it is gone.
import { HUNT_CARD_COUNT, huntCardName } from "@hype/contracts/hunt";
import { HuntCardModel, HuntModel, InventoryItemModel } from "@hype/db";
import {
	HUNT_NEWS_SECONDS,
	type HuntCardClaim,
	type HuntCardClaimResult,
	type HuntCardPlaced,
	type HuntGameResponse,
	type HuntNews,
} from "@hype/game-contract";
import type { z } from "zod";

import type { EventCtx } from "../game/core/registry";
import { areaText, canHide, cluesOf } from "./clues";
import {
	cardsOf,
	closePlacement,
	type HuntCardDoc,
	type HuntDoc,
	type Id,
	MINUTE_MS,
	runningHunt,
} from "./hunts";

const unix = (at: Date) => Math.floor(at.getTime() / 1000);

const NAME_MAX = 32;
// Colour codes of the game chat and other control characters, and the braces
// of the plugins' colour tags.
// biome-ignore lint/suspicious/noControlCharactersInRegex: they are what must go
const NOT_IN_CHAT_RE = /[\u0000-\u001F\u007F{}]/gu;

/** A player's name as one plain piece of a chat line. */
export const chatName = (name: string | null | undefined): string =>
	[...(name ?? "").replace(NOT_IN_CHAT_RE, "").trim()]
		.slice(0, NAME_MAX)
		.join("") || "A player";

const lastWon = async (since: Date): Promise<HuntDoc | null> =>
	await HuntModel.findOne({ endedAt: { $gte: since }, state: "won" })
		.sort({ endedAt: -1 })
		.lean<HuntDoc>();

/** What happened in the last five minutes, for the chat of every server. */
async function huntNews(
	hunt: HuntDoc | null,
	cards: readonly HuntCardDoc[],
	now: Date
): Promise<HuntNews[]> {
	const since = new Date(now.getTime() - HUNT_NEWS_SECONDS * 1000);
	const news: HuntNews[] = [];
	const won = await lastWon(since);
	if (won?.endedAt && won.winner) {
		news.push({
			at: unix(won.endedAt),
			id: `hunt:${won.number}:won`,
			text: `${chatName(won.winner.name)} has all nine cards and won The Hunt!`,
		});
	}
	const found = cards.filter((card) => card.foundBy).length;
	for (const card of hunt ? cards : []) {
		const name = huntCardName(card.card);
		if (card.foundAt && card.foundAt >= since) {
			news.push({
				at: unix(card.foundAt),
				id: `hunt:${card.foundPlacement}:found`,
				text: `${chatName(card.foundName)} found the ${name}! ${found} of ${HUNT_CARD_COUNT} cards are found.`,
			});
		}
		const place = card.placement;
		if (place?.confirmedAt && place.confirmedAt >= since) {
			const clue = cluesOf(place, now).clues[0]?.text;
			news.push({
				at: unix(place.confirmedAt),
				id: `hunt:${place.id}:out`,
				text: `The ${name} is hidden on one of our servers. ${clue ? `${clue}. ` : ""}More clues: titan.tf/hunt`,
			});
		}
	}
	return news.sort((a, b) => a.at - b.at).slice(-8);
}

/** `GET /api/game/v1/hunt`. Asking also says that the server is still there. */
export async function gameHunt(
	serverId: Id | string,
	map: string,
	now: Date = new Date()
): Promise<HuntGameResponse> {
	const hunt = await runningHunt();
	const cards = hunt ? await cardsOf(hunt._id) : [];
	const answer: HuntGameResponse = {
		card: null,
		news: await huntNews(hunt, cards, now),
		now: unix(now),
	};
	const mine = cards.find(
		(card) =>
			!card.foundBy && String(card.placement?.serverId) === String(serverId)
	);
	if (!(hunt && mine?.placement)) {
		return answer;
	}
	const place = mine.placement;
	// The first question settles the map: the list of servers can be behind.
	const wrongMap = place.seenAt ? place.map !== map : !canHide(map);
	if (wrongMap) {
		await closePlacement(mine._id, place.id);
		return answer;
	}
	const seen = await HuntCardModel.updateOne(
		{ _id: mine._id, foundBy: null, "placement.id": place.id },
		{ $set: { "placement.map": map, "placement.seenAt": now } }
	);
	if (seen.matchedCount > 0) {
		answer.card = {
			card: mine.card,
			hunt: hunt.number,
			name: huntCardName(mine.card),
			placement: place.id,
			theme: hunt.theme,
		};
	}
	return answer;
}

/** `hunt.card.placed`: the card is out. The first one starts the clues. */
export async function applyHuntCardPlaced(
	ctx: EventCtx,
	p: HuntCardPlaced
): Promise<{ live: boolean }> {
	const hunt = await runningHunt(ctx.session);
	if (!hunt) {
		return { live: false };
	}
	const place = {
		foundBy: null,
		huntId: hunt._id,
		"placement.id": p.placement,
		"placement.serverId": ctx.server._id,
	};
	const res = await HuntCardModel.updateOne(
		place,
		{ $set: { "placement.area": areaText(p) } },
		{ session: ctx.session }
	);
	if (res.matchedCount === 0) {
		return { live: false };
	}
	await HuntCardModel.updateOne(
		{ ...place, "placement.confirmedAt": null },
		{ $set: { "placement.confirmedAt": ctx.receivedAt } },
		{ session: ctx.session }
	);
	return { live: true };
}

type ClaimResult = z.input<typeof HuntCardClaimResult>;

/** `hunt.card.claim`: the first player who touches the card gets its one copy. */
export async function applyHuntCardClaim(
	ctx: EventCtx,
	p: HuntCardClaim
): Promise<ClaimResult> {
	const { session, userId } = ctx;
	const hunt = await runningHunt(session);
	const foundCount = async () =>
		hunt
			? await HuntCardModel.countDocuments(
					{ foundBy: { $ne: null }, huntId: hunt._id },
					{ session }
				)
			: 0;
	if (!hunt) {
		return { card: null, found: 0, result: "gone" };
	}
	if (!userId) {
		return { card: null, found: await foundCount(), result: "noAccount" };
	}
	const now = ctx.receivedAt;
	const card = await HuntCardModel.findOneAndUpdate(
		{
			foundBy: null,
			huntId: hunt._id,
			"placement.id": p.placement,
			"placement.serverId": ctx.server._id,
		},
		{
			$set: {
				foundAt: now,
				foundBy: userId,
				foundName: ctx.profile?.name || "A player",
				foundPlacement: p.placement,
				foundSteamId: ctx.steamId,
			},
		},
		{ returnDocument: "before", session }
	).lean<HuntCardDoc>();
	if (!card) {
		// The answer to an earlier claim of the same player got lost.
		const mine = await HuntCardModel.findOne(
			{ foundBy: userId, foundPlacement: p.placement, huntId: hunt._id },
			{ card: 1 },
			{ session }
		).lean<{ card: number }>();
		return {
			card: mine?.card ?? null,
			found: await foundCount(),
			result: mine ? "yours" : "gone",
		};
	}
	// Staff ending the hunt at the same moment writes this row too: one of the
	// two starts over and sees what the other did.
	const open = await HuntModel.updateOne(
		{ _id: hunt._id, state: "running" },
		{ $set: { nextAt: new Date(now.getTime() + hunt.gapMinutes * MINUTE_MS) } },
		{ session }
	);
	if (open.matchedCount === 0) {
		ctx.retry("HUNT_CHANGED");
	}
	const granted = await ctx.rewards.grant(
		userId,
		[
			{
				earned: { kind: "hunt" },
				itemRef: String(card.itemId),
				kind: "item",
				qty: 1,
			},
		],
		{ reason: ctx.type }
	);
	const copyId = granted.items[0]?.inventoryIds[0];
	const copy = copyId
		? await InventoryItemModel.findById(
				copyId,
				{ serial: 1 },
				{ session }
			).lean<{ serial?: number | null }>()
		: null;
	if (typeof copy?.serial !== "number") {
		throw new Error(`hunt ${hunt.number}: card ${card.card} has no copy`);
	}
	await HuntCardModel.updateOne(
		{ _id: card._id },
		{
			$set: {
				foundMap: card.placement?.map ?? null,
				placement: null,
				serial: copy.serial,
			},
		},
		{ session }
	);
	ctx.audit({ card: card.card, hunt: hunt.number, serial: copy.serial });
	return { card: card.card, found: await foundCount(), result: "yours" };
}

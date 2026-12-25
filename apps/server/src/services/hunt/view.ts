// The Hunt (#387) as the site shows it. Never the server a card is on, and the
// map only once its clue is due.
import {
	HUNT_CARD_COUNT,
	HUNT_CARDS,
	HUNT_GEMS,
	HUNT_TITLE_TEXT,
	type HuntAnswer,
	type HuntCardView,
	type HuntMine,
	type HuntNow,
	type HuntView,
} from "@hype/contracts/hunt";
import { HuntModel } from "@hype/db";

import { cluesOf } from "./clues";
import {
	cardsOf,
	type HuntCardDoc,
	type HuntDoc,
	heldCards,
	type Id,
	iso,
	itemsById,
	nextCard,
	runningHunt,
	winnerCardsOf,
	winnerOf,
} from "./hunts";
import { huntSettings, nextHunt, returnDaysOf } from "./settings";
import { leavesOf } from "./watch";

function cardView(card: HuntCardDoc): HuntCardView {
	const look = HUNT_CARDS[card.card - 1];
	return {
		card: card.card,
		foundAt: iso(card.foundAt),
		foundBy:
			card.foundBy && card.foundSteamId
				? { name: card.foundName ?? "", steamId: card.foundSteamId }
				: null,
		foundMap: card.foundMap ?? null,
		image: look?.image ?? "",
		itemId: String(card.itemId),
		name: look?.name ?? "Card",
	};
}

const QUIET: Omit<HuntNow, "phase"> = {
	card: null,
	clues: [],
	nextAt: null,
	nextClueAt: null,
};

/** What goes on in the hunt at `now`. */
export function huntNow(
	hunt: HuntDoc,
	cards: readonly HuntCardDoc[],
	now: Date
): HuntNow {
	if (hunt.state !== "running") {
		return { ...QUIET, phase: "over" };
	}
	const next = nextCard(cards);
	if (!next) {
		return { ...QUIET, phase: "race" };
	}
	// Until the game server says it is there, players hear nothing yet.
	if (!next.placement?.confirmedAt) {
		return {
			...QUIET,
			card: next.card,
			nextAt: iso(hunt.nextAt),
			phase: "waiting",
		};
	}
	const { clues, nextClueAt } = cluesOf(next.placement, now);
	return {
		card: next.card,
		clues,
		nextAt: null,
		nextClueAt: iso(nextClueAt),
		phase: "hidden",
	};
}

/** The hunt that runs, else the last one that came to its end. */
async function huntToShow(): Promise<HuntDoc | null> {
	return (
		(await runningHunt()) ??
		(await HuntModel.findOne({ state: { $in: ["won", "over"] } })
			.sort({ endedAt: -1 })
			.lean<HuntDoc>())
	);
}

async function huntView(hunt: HuntDoc, now: Date): Promise<HuntView> {
	const [cards, prizes] = await Promise.all([
		cardsOf(hunt._id),
		itemsById([hunt.prizeItemId]),
	]);
	return {
		cards: cards.map(cardView),
		endedAt: iso(hunt.endedAt),
		endsAt: iso(hunt.endsAt),
		found: cards.filter((card) => card.foundBy).length,
		gems: HUNT_GEMS,
		name: hunt.name,
		now: huntNow(hunt, cards, now),
		number: hunt.number,
		prize: prizes.get(String(hunt.prizeItemId)) ?? null,
		startedAt: iso(hunt.startedAt),
		state:
			hunt.state === "won" || hunt.state === "over" ? hunt.state : "running",
		theme: hunt.theme,
		title: HUNT_TITLE_TEXT,
		winner: winnerOf(hunt),
		winnerCards: winnerCardsOf(hunt),
	};
}

/** `GET /api/hunt`. */
export async function publicHunt(now: Date = new Date()): Promise<HuntAnswer> {
	const [hunt, settings] = await Promise.all([huntToShow(), huntSettings()]);
	const [next, view] = await Promise.all([
		nextHunt(settings, now),
		hunt && huntView(hunt, now),
	]);
	const prizes = await itemsById([next?.prizeItemId]);
	return {
		hunt: view,
		next: next && {
			at: next.at.toISOString(),
			prize: prizes.get(String(next.prizeItemId)) ?? null,
		},
		returnDays: returnDaysOf(settings),
	};
}

/** `GET /api/hunt/mine`: the cards of the running hunt this player holds. */
export async function myHunt(
	userId: Id,
	now: Date = new Date()
): Promise<HuntMine> {
	const hunt = await runningHunt();
	if (!hunt) {
		return { held: [], hunt: null, leaves: [] };
	}
	const [cards, settings] = await Promise.all([
		cardsOf(hunt._id),
		huntSettings(),
	]);
	return {
		held: await heldCards(cards, userId),
		hunt: hunt.number,
		leaves: leavesOf(hunt, cards, userId, settings, now),
	};
}

/** Every card is in one hand. */
export const isFullHand = (held: readonly number[]): boolean =>
	held.length === HUNT_CARD_COUNT;

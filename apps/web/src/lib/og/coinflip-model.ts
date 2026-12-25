/**
 * The share card and search text of a coinflip (#435): both players with
 * what they put in, an open seat until somebody joins, and the winner once
 * it is flipped. Played with Lucky Coins; a game from before them (`coins`
 * 0) was played with items. Pure; load-arcade.ts reads the data.
 */
import {
	type CoinflipDetail,
	coinsText,
	type ItemView,
	type PlayerCard,
} from "@hype/contracts/coinflip";

import { SIDE_LABEL } from "@/components/coinflip/lib";

import { itemArt, itemsWorth, knownName } from "./arcade-parts";
import type { DetailCardModel, DetailSide } from "./detail-card";
import { clampText } from "./text";

const DESCRIPTION_MAX = 160;

/** The coinflip number of `/arcade/coinflips/<number>`, null when it is none. */
export function coinflipNumber(segment: string | undefined): number | null {
	const number = Number(segment);
	return Number.isSafeInteger(number) && number > 0 ? number : null;
}

/**
 * No result and nobody can join: it was cancelled, or it is an item game
 * from before Lucky Coins that was never flipped (its items go back).
 */
const isCancelled = (cf: CoinflipDetail) =>
	cf.ended ? !(cf.winningSide && cf.winner) : cf.coins <= 0;

const hostWon = (cf: CoinflipDetail) =>
	cf.winner !== null && cf.winner.userId === cf.host?.userId;

/** Who won and who lost, by name; null for a name that is not known. */
function outcomeOf(cf: CoinflipDetail) {
	return {
		loser: knownName(hostWon(cf) ? cf.participant : cf.host),
		winner: knownName(cf.winner),
	};
}

/** The state in words: open and what it takes to join, or who won what. */
function storyOf(cf: CoinflipDetail): string {
	const pot = coinsText(cf.coins * 2);
	if (!cf.ended) {
		const host = knownName(cf.host) ?? "The host";
		return `Open to join. ${host} put in ${coinsText(cf.coins)}. The winner gets all ${pot}.`;
	}
	const outcome = outcomeOf(cf);
	const winner = outcome.winner ?? "A player";
	const result = `${winner} won against ${outcome.loser ?? "another player"}`;
	if (cf.coins > 0) {
		return `${result} and got all ${pot}.`;
	}
	const stakes = itemsWorth(
		cf.hostItems.length + cf.participantItems.length,
		cf.total
	);
	// Not "won $X": one item of the pot went to the lottery as the house cut.
	return stakes
		? `${result}. Both sides together put in ${stakes}.`
		: `${result}.`;
}

/** One player; `items` and `sum` only tell something in an item game. */
const sideOf = (
	cf: CoinflipDetail,
	player: PlayerCard | null,
	stake: { items: ItemView[]; sum: number },
	won: boolean
): DetailSide => ({
	avatar: player?.avatar || null,
	items: stake.items.map(itemArt),
	name: knownName(player) ?? "",
	note:
		cf.coins > 0
			? coinsText(cf.coins)
			: itemsWorth(stake.items.length, stake.sum, ", "),
	won,
});

/** The card of a coinflip; null for one without a flip nobody can join. */
export function coinflipCard(cf: CoinflipDetail): DetailCardModel | null {
	if (isCancelled(cf)) {
		return null;
	}
	const title = `Coinflip #${cf.number}`;
	const story = storyOf(cf);
	const open = !(cf.ended || cf.participant);
	const seat: DetailSide = open
		? { avatar: null, name: null, note: coinsText(cf.coins) }
		: sideOf(
				cf,
				cf.participant,
				{ items: cf.participantItems, sum: cf.participantSum },
				cf.ended && !hostWon(cf)
			);
	return {
		alt: `${title} on titan.tf. ${story}`,
		art: {
			kind: "versus",
			sides: [
				sideOf(
					cf,
					cf.host,
					{ items: cf.hostItems, sum: cf.hostSum },
					cf.ended && hostWon(cf)
				),
				seat,
			],
		},
		facts: cf.winningSide
			? [{ label: "Winning side", value: SIDE_LABEL[cf.winningSide] }]
			: [{ label: "Open side", value: SIDE_LABEL[cf.participantSide] }],
		kind: "Coinflip",
		text: story,
		title,
	};
}

/** Title, description and robots of a coinflip's page. */
export function coinflipSeo(cf: CoinflipDetail): {
	description: string;
	noindex: boolean;
	title: string;
} {
	const name = `Coinflip #${cf.number}`;
	if (isCancelled(cf)) {
		return {
			description: `${name} in the titan.tf arcade closed without a flip.`,
			noindex: true,
			title: name,
		};
	}
	const description = clampText(
		`${storyOf(cf)} A 1v1 coinflip in the titan.tf arcade.`,
		DESCRIPTION_MAX
	);
	if (!cf.ended) {
		return {
			description,
			noindex: false,
			title: `${name}: open for ${coinsText(cf.coins)}`,
		};
	}
	const { loser, winner } = outcomeOf(cf);
	return {
		description,
		noindex: false,
		title: winner && loser ? `${name}: ${winner} beat ${loser}` : name,
	};
}

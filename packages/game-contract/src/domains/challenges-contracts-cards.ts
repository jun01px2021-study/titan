// challenges-contracts: challenge cards (titantf/titan#111). A player makes a
// card (a name, one LAW objective and a goal), others play and rate it. Cards
// give nothing: no items, credits or XP.
// - events `cards.create`, `cards.start`, `cards.stop`, `cards.rate`,
//   `cards.delete` (the in-game browser of titan-challenges);
// - counter `card:<runId>` and section `cards` (private): the cards the player
//   plays now, counted like Campaign contracts;
// - reads: `GET /players/:id/challenge-cards` and
//   `GET /challenge-cards/objectives`.
// After changing this file run `bun run game:gen-sp` and `bun run --cwd packages/game-contract docs:gen`.
import { z } from "zod";

import { cleanString, ObjectIdString } from "../common";
import { LawFilterSchema } from "../law";
import { defineCounterPrefix, defineEvent, defineSection } from "../registry";

/**
 * Limits of `@hype/contracts/challenge-cards` (this package depends on zod
 * only); services/game/challenges-contracts/cards.test.ts keeps them the same.
 */
export const CARD_GAME_LIMITS = {
	/** Cards a player can play at once. */
	active: 3,
	maxStars: 5,
	nameMax: 32,
	nameMin: 3,
	/** Most cards one list of the browser holds. */
	page: 50,
	searchMax: 40,
	searchMin: 2,
} as const;

/** Lists of the in-game browser. */
export const CARD_GAME_TABS = [
	"trending",
	"top",
	"mine",
	"completed",
	"search",
] as const;
export const CARD_RUN_STATES = [
	"none",
	"active",
	"stopped",
	"completed",
] as const;

const L = CARD_GAME_LIMITS;
const stars = z.number().int().min(1).max(L.maxStars);
const cardRef = z.object({ cardId: ObjectIdString });

export const cardsCreate = defineEvent({
	class: "progress",
	description:
		"Make a challenge card: a name, one LAW objective (`code` from `GET /challenge-cards/objectives`) and a goal in its range. The name is cleaned and checked with the site's word filter. `CARD_NAME_LENGTH`, `CARD_NAME_BLOCKED`, `CARD_OBJECTIVE` (not offered now), `CARD_GOAL` (out of range), `CARD_LIMIT` (too many open cards), `CARD_DAILY_LIMIT` (too many made in 24 hours), `CARD_NOT_ALLOWED` (muted or gagged).",
	domain: "challenges-contracts",
	emitters: ["titan-challenges"],
	immediate: true,
	limits: { perPlayerPerMinute: 6 },
	payload: z.object({
		code: z.string().regex(/^[a-z0-9_]{1,48}$/, "Invalid objective code"),
		goal: z.number().int().min(1).max(1_000_000),
		/** Longer than the limit is refused, not cut: the player picks the name. */
		name: cleanString(L.nameMax * 2),
	}),
	result: z.object({ cardId: ObjectIdString, name: z.string() }),
	type: "cards.create",
});

export const cardsStart = defineEvent({
	class: "progress",
	description: `Play a card: it joins the \`cards\` section and counts from now on, at most ${L.active} at once (\`CARD_ACTIVE_LIMIT\`). A card stopped before goes on where it was; a completed one cannot be played again (\`CARD_COMPLETED\`). \`CARD_NOT_FOUND\` when it is gone.`,
	domain: "challenges-contracts",
	emitters: ["titan-challenges"],
	immediate: true,
	limits: { perPlayerPerMinute: 20 },
	payload: cardRef,
	result: z.object({ cardId: ObjectIdString, name: z.string() }),
	type: "cards.start",
});

export const cardsStop = defineEvent({
	class: "progress",
	description:
		"Stop playing a card. The progress is kept. `CARD_NOT_FOUND` when the player does not play it.",
	domain: "challenges-contracts",
	emitters: ["titan-challenges"],
	immediate: true,
	limits: { perPlayerPerMinute: 20 },
	payload: cardRef,
	result: cardRef,
	type: "cards.stop",
});

export const cardsRate = defineEvent({
	class: "progress",
	description:
		"Rate a card with 1 to 5 stars: one rating per account, a new one replaces the old. `CARD_OWN` for the maker, `CARD_NOT_PLAYED` before the player has made progress on it, `CARD_NOT_FOUND` when it is gone.",
	domain: "challenges-contracts",
	emitters: ["titan-challenges"],
	immediate: true,
	limits: { perPlayerPerMinute: 20 },
	payload: cardRef.extend({ stars }),
	result: cardRef.extend({ stars }),
	type: "cards.rate",
});

export const cardsDelete = defineEvent({
	class: "progress",
	description:
		"Take the player's own card out of the browser. Players who already play it can finish it. `CARD_NOT_FOUND` when it is not theirs or already gone.",
	domain: "challenges-contracts",
	emitters: ["titan-challenges"],
	immediate: true,
	limits: { perPlayerPerMinute: 20 },
	payload: cardRef,
	result: cardRef,
	type: "cards.delete",
});

export const cardCounter = defineCounterPrefix({
	description:
		"Progress of a challenge card the player plays (`<runId>` = `cards.items[].id`), with the same caps and refusals as `challenge`. At the goal the card is completed (notice `cards.completed`); nothing is paid.",
	domain: "challenges-contracts",
	examples: ["card:65f1c0ffee0000000000abcd"],
	ownedId: true,
	prefix: "card",
});

export const CardsSectionSchema = z.object({
	items: z
		.array(
			z.object({
				cardId: ObjectIdString,
				/** Always the whole objective: a card has no extra rules. */
				filter: LawFilterSchema,
				goal: z.number().int().min(1),
				/** Run id: the counter key is `card:<id>`. */
				id: ObjectIdString,
				module: z.string(),
				name: z.string(),
				progress: z.number().int().min(0),
			})
		)
		.max(L.active),
});
export type CardsSection = z.infer<typeof CardsSectionSchema>;

export const cardsSection = defineSection({
	description: `The challenge cards the player plays now, in the order they first started them (at most ${L.active}).`,
	domain: "challenges-contracts",
	name: "cards",
	schema: CardsSectionSchema,
	visibility: "private",
});

/** One card in a list of the in-game browser (flat: ripext reads it by key). */
export const CardGameItem = z.object({
	author: z.string(),
	code: z.string(),
	completions: z.number().int().min(0),
	goal: z.number().int().min(1),
	id: z.string(),
	/** The objective's name, like "Headshot damage". */
	label: z.string(),
	/** The caller made it and can still delete it. */
	mine: z.boolean(),
	name: z.string(),
	/** Players who started it. */
	plays: z.number().int().min(0),
	/** The caller's own progress. */
	progress: z.number().int().min(0),
	/** Average stars times 10 (43 = 4.3), 0 without a rating. */
	ratingTenths: z.number().int().min(0).max(50),
	ratings: z.number().int().min(0),
	/** The caller's own rating, 0 = none. */
	stars: z.number().int().min(0).max(L.maxStars),
	status: z.enum(CARD_RUN_STATES),
});
export type CardGameItem = z.infer<typeof CardGameItem>;

/** `GET /players/:steamId64/challenge-cards` */
export const CardGameList = z.object({ items: z.array(CardGameItem) });
export type CardGameList = z.infer<typeof CardGameList>;

/** `GET /challenge-cards/objectives` */
export const CardGameObjectives = z.object({
	items: z.array(
		z.object({
			code: z.string(),
			label: z.string(),
			max: z.number().int(),
			min: z.number().int(),
		})
	),
});
export type CardGameObjectives = z.infer<typeof CardGameObjectives>;

// One-time data step (titantf/titan#195): the quotes the list starts with.
// Every line is spoken in TF2 or in its "Meet the Team" videos and is copied
// from the transcripts on the official TF2 wiki (wiki.teamfortress.com:
// "Meet the ..." and "... responses"). A marker in `data_migrations` makes a
// re-run a no-op, so what staff change or remove stays that way (job
// `seed-daily-quotes`, jobs/pkg-daily-quotes.ts).
import type { DailyQuote } from "@hype/contracts/daily-quotes";
import { DailyQuoteModel, mongoose } from "@hype/db";

export const DAILY_QUOTES_SEED_ID = "daily-quotes-195";

const LINES: Record<string, readonly string[]> = {
	Administrator: [
		"How could you all die at once?",
		"Success! Despite your friendships.",
		"You have failed me... with your friendships.",
		"You've lost the wave. Perhaps I should just hire them!",
	],
	Demoman: [
		"I'm a grim bloody fable... with an unhappy bloody end!",
		"What makes me a good Demoman?",
	],
	Engineer: [
		"Another satisfied customer!",
		"Hey look, buddy, I'm an Engineer. That means I solve problems.",
		"Sometimes, you just need a little less gun.",
	],
	Heavy: [
		"I am bulletproof!",
		"I've yet to meet one that can outsmart bullet.",
		"Who touched my gun!?",
	],
	Medic: [
		"Anyway, that's how I lost my medical license, heh.",
		"Let's go practice medicine...",
		"The sound of progress, my friend.",
	],
	Merasmus: [
		"Big heads! The horror! The horror!",
		"Fools! You'll never find me!",
	],
	"Miss Pauling": [
		"Don't worry, I can make the bodies disappear.",
		"Nice work. And don't worry, you were never there.",
	],
	Pyro: ["Hudda hudda huh!", "Mmph mphna mprh."],
	"Saxton Hale": [
		"I'll buy your whole team out, with my damn bare hands!",
		"Less buildin', more fightin'!",
		"Your toys are no match for me!",
	],
	Scout: [
		"Grass grows, birds fly, sun shines, and brotha'- I hurt people.",
		"I'm a force a' nature!",
	],
	Sniper: [
		"Have a plan to kill everyone you meet.",
		"I'll be honest with ya: my parents do not care for it.",
		"Professionals have standards.",
		"Snipin's a good job, mate!",
	],
	Soldier: [
		"If fighting is sure to result in victory, then you must fight!",
		"Less talk, more fight.",
		"Never bring a bat to a battlefield, war is not a game.",
		"Your mouth wrote checks, my gun has cashed them.",
	],
	Spy: [
		"Death is but a doorway.",
		"No? Then we still have a problem.",
		"Tell no one of this.",
		"Winning is my only vice!",
	],
};

export const DAILY_QUOTES_SEED: readonly DailyQuote[] = Object.entries(
	LINES
).flatMap(([speaker, texts]) => texts.map((text) => ({ speaker, text })));

interface MigrationMarker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () =>
	mongoose.connection.collection<MigrationMarker>("data_migrations");

/**
 * Add the quotes above once. Returns how many were added, or null when the
 * step ran before. Safe on two replicas at once: every write is an upsert
 * that only inserts.
 */
export async function seedDailyQuotesOnce(): Promise<{
	changed: number;
} | null> {
	if (await markers().findOne({ _id: DAILY_QUOTES_SEED_ID })) {
		return null;
	}
	const results = await Promise.all(
		DAILY_QUOTES_SEED.map((quote) =>
			DailyQuoteModel.updateOne(
				quote,
				{ $setOnInsert: { createdById: null, enabled: true } },
				{ upsert: true }
			)
		)
	);
	const changed = results.reduce((sum, r) => sum + r.upsertedCount, 0);
	await markers().updateOne(
		{ _id: DAILY_QUOTES_SEED_ID },
		{ $setOnInsert: { at: new Date(), changed } },
		{ upsert: true }
	);
	return { changed };
}

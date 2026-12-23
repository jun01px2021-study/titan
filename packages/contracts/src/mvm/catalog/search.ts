// One search for everything the Mission Maker can pick (#1618): attributes,
// conditions, settings, items, templates, sounds. Finds plain words ("faster
// shooting"), internal names, synonyms and small typos, best match first.

/** What a list hands the search for each of its entries. */
export interface SearchText {
	label?: string;
	means?: string;
	/** The name a mission file writes. */
	name: string;
	words?: string;
}

export interface SearchIndex<T> {
	entries: readonly {
		item: T;
		name: string;
		/** The words of the name and the label. */
		title: ReadonlySet<string>;
		/** Word to how much a match on it counts. */
		tokens: ReadonlyMap<string, number>;
	}[];
	/** Every word of the list. */
	words: ReadonlySet<string>;
}

/** Words that mean the same to a maker. Each row holds word stems. */
const SAME: readonly (readonly string[])[] = [
	["shoot", "fire", "attack", "shot"],
	["fast", "quick", "speed", "rapid", "rate", "haste"],
	["slow", "sluggish"],
	["more", "bigger", "big", "increase", "bonus", "extra", "higher", "larger"],
	["less", "smaller", "reduce", "penalty", "fewer", "lower", "decrease"],
	["health", "hp", "life", "hitpoint"],
	["heal", "regen", "mend"],
	["ammo", "clip", "magazine", "mag", "bullet"],
	["crit", "critical", "kritz"],
	["uber", "ubercharge", "invulnerable", "invincible", "god", "immune"],
	["jump", "hop", "leap"],
	["bomb", "flag", "intelligence", "intel"],
	["scale", "size", "giant"],
	["sound", "audio", "noise", "voice"],
	["explode", "explosion", "blast", "splash", "explosive"],
	["burn", "fire", "flame", "ignite", "afterburn"],
	["knockback", "push", "pushback", "force", "knock"],
	["money", "credit", "cash", "currency"],
	["robot", "bot"],
	["stun", "freeze", "daze", "paralyse"],
	["invisible", "cloak", "stealth"],
	["resist", "resistance", "protection", "armor", "armour", "taken"],
	["damage", "dmg", "hurt"],
	["accuracy", "spread", "accurate"],
	["move", "walk", "run", "movement"],
	["duration", "time", "length", "seconds"],
	["building", "engy", "build"],
	["model", "skin", "look"],
	["infinite", "unlimited", "endless", "drain"],
	["rocket", "projectile", "missile"],
	["no", "cancel", "without", "disable", "never", "cannot", "not", "dont"],
	["colour", "color", "paint", "tint"],
];

const synonyms = new Map<string, Set<string>>();
for (const row of SAME) {
	for (const word of row) {
		synonyms.set(word, new Set([...(synonyms.get(word) ?? []), ...row]));
	}
}

const SMALL_WORDS = new Set(
	"a an and are as at be by for from in into is it its of or that the their them this to when while with you your".split(
		" "
	)
);

const ACCENTS = /[\u0300-\u036f]/g;
const CAMEL = /([a-z0-9])([A-Z])/g;
const NOT_WORD = /[^a-z0-9]+/;
const ENDINGS = ["ings", "ing", "ers", "er", "ed", "es", "s"] as const;

const plain = (text: string) => text.normalize("NFD").replace(ACCENTS, "");

/** A word without its ending, so "shooting" and "shoots" meet. */
export function stem(word: string): string {
	const ending = word.endsWith("eed")
		? undefined
		: ENDINGS.find(
				(end) => word.endsWith(end) && word.length - end.length >= 3
			);
	const base = ending ? word.slice(0, -ending.length) : word;
	const twice = base.length > 3 && base.at(-1) === base.at(-2);
	if (twice && ending && !base.endsWith("s") && !base.endsWith("l")) {
		return base.slice(0, -1);
	}
	return base.length > 3 && base.endsWith("e") ? base.slice(0, -1) : base;
}

/** The search words of a text: lower case, no accents, CamelCase apart. */
export function wordsOf(text: string): string[] {
	return plain(text)
		.replace(CAMEL, "$1 $2")
		.toLowerCase()
		.split(NOT_WORD)
		.filter((word) => word && !SMALL_WORDS.has(word))
		.map(stem);
}

const stemmed = new Map(
	[...synonyms].map(([word, row]) => [stem(word), new Set([...row].map(stem))])
);

/** Whether two words differ by at most `most` typed letters. */
export function near(a: string, b: string, most: number): boolean {
	if (Math.abs(a.length - b.length) > most) {
		return false;
	}
	let before: number[] = [];
	let row = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i += 1) {
		const next = [i];
		for (let j = 1; j <= b.length; j += 1) {
			const same = a[i - 1] === b[j - 1] ? 0 : 1;
			let cost = Math.min(
				(row[j] ?? 0) + 1,
				(next[j - 1] ?? 0) + 1,
				(row[j - 1] ?? 0) + same
			);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
				cost = Math.min(cost, (before[j - 2] ?? 0) + 1);
			}
			next.push(cost);
		}
		before = row;
		row = next;
	}
	return (row[b.length] ?? most + 1) <= most;
}

const WEIGHTS = { label: 1, means: 0.6, name: 1, words: 0.85 } as const;
const FIELDS = ["name", "label", "words", "means"] as const;

/** Prepares a list for searching. */
export function searchIndex<T>(
	items: readonly T[],
	textOf: (item: T) => SearchText
): SearchIndex<T> {
	const words = new Set<string>();
	const entries = items.map((item) => {
		const text = textOf(item);
		const tokens = new Map<string, number>();
		for (const field of FIELDS) {
			for (const word of wordsOf(text[field] ?? "")) {
				tokens.set(word, Math.max(tokens.get(word) ?? 0, WEIGHTS[field]));
			}
		}
		for (const word of tokens.keys()) {
			words.add(word);
		}
		const title = new Set(wordsOf(`${text.name} ${text.label ?? ""}`));
		return { item, name: plain(text.name).toLowerCase(), title, tokens };
	});
	return { entries, words };
}

/** How well one word of the list answers one typed word, 0 for not at all. */
function wordMatch(typed: string, word: string): number {
	if (typed === word) {
		return 1;
	}
	if (word.startsWith(typed)) {
		return typed.length > 1 ? 0.6 + (0.3 * typed.length) / word.length : 0.3;
	}
	if (stemmed.get(typed)?.has(word)) {
		return 0.7;
	}
	if (typed.length > 2 && word.includes(typed)) {
		return 0.45;
	}
	const letters = Math.min(typed.length, word.length);
	if (letters < 4) {
		return 0;
	}
	return near(typed, word, letters > 6 ? 2 : 1) ? 0.4 : 0;
}

/** Every word of the list that answers a typed one, and how well. */
function answers(typed: string, words: ReadonlySet<string>) {
	const found = new Map<string, number>();
	for (const word of words) {
		const score = wordMatch(typed, word);
		if (score > 0) {
			found.set(word, score);
		}
	}
	// A typo only counts when nothing is spelled that way.
	const exact = [...found.values()].some((score) => score > 0.4);
	return exact ? new Map([...found].filter(([, score]) => score > 0.4)) : found;
}

function nameBonus(name: string, query: string): number {
	if (name === query) {
		return 3;
	}
	if (name.startsWith(query)) {
		return 0.5;
	}
	return name.includes(query) ? 0.25 : 0;
}

/** How well an entry answers every typed word, 0 when it misses too many. */
function entryScore(
	{ title, tokens }: SearchIndex<unknown>["entries"][number],
	wanted: readonly ReadonlyMap<string, number>[]
): number {
	let score = 0;
	let missed = 0;
	const met = new Set<string>();
	for (const answer of wanted) {
		const worths = [...tokens].map(([word, weight]) => {
			const worth = (answer.get(word) ?? 0) * weight;
			if (worth > 0 && title.has(word)) {
				met.add(word);
			}
			return worth;
		});
		const best = Math.max(0, ...worths);
		score += best;
		missed += best === 0 ? 1 : 0;
	}
	if (missed > wanted.length / 3) {
		return 0;
	}
	// A name that is all about the query goes before one that mentions it.
	const about = title.size > 0 ? (met.size / title.size) * 0.6 : 0;
	return Math.max(0, score + about - missed);
}

/**
 * The entries that answer the query, best first. `boost` lifts what suits the
 * robot at hand: 0 is no help, 1 is as good as a whole matching word.
 */
export function search<T>(
	index: SearchIndex<T>,
	query: string,
	options: { boost?: (item: T) => number; limit?: number } = {}
): T[] {
	const typed = [...new Set(wordsOf(query))];
	const text = plain(query).trim().toLowerCase();
	const { boost = () => 0, limit = Number.POSITIVE_INFINITY } = options;
	if (!text) {
		return index.entries
			.map(({ item }) => ({ fit: boost(item), item }))
			.sort((a, b) => b.fit - a.fit)
			.slice(0, limit)
			.map(({ item }) => item);
	}
	const wanted = typed.map((word) => answers(word, index.words));
	return index.entries
		.map((entry) => ({
			entry,
			score: nameBonus(entry.name, text) + entryScore(entry, wanted),
		}))
		.filter(({ score }) => score > 0)
		.map(({ entry, score }) => ({
			item: entry.item,
			score: score + boost(entry.item),
			size: entry.tokens.size,
		}))
		.sort((a, b) => b.score - a.score || a.size - b.size)
		.slice(0, limit)
		.map(({ item }) => item);
}

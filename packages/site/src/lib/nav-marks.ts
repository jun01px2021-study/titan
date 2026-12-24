// Which counter each sidebar entry carries (#1559): an entry counts its own
// page and every page under it, so a shut group still shows its sum.
import {
	NEWS_COUNTED,
	NEWS_HREF,
	NEWS_TODO,
	type News,
	type SectionNews,
} from "@hype/contracts/whats-new";

export interface Mark {
	/** Something waits for the player: "!" instead of the number. */
	claim: boolean;
	count: number;
	/** Why the mark is there, in a few words each (#1869). */
	why?: readonly string[];
}

export const NO_MARK: Mark = { claim: false, count: 0 };

export interface MarkedEntry {
	children?: readonly MarkedEntry[];
	href: string;
	pages?: readonly MarkedEntry[];
}

const hrefsOf = (entry: MarkedEntry): string[] => [
	entry.href,
	...[...(entry.children ?? []), ...(entry.pages ?? [])].flatMap(hrefsOf),
];

/** The number a counter shows: three digits are too wide for it. */
export const countText = (count: number): string =>
	count > 99 ? "99+" : String(count);

const counted = (
	count: number,
	[one, many]: readonly [string, string]
): Mark => ({
	claim: false,
	count,
	why: count > 0 ? [`${countText(count)} ${count === 1 ? one : many}`] : [],
});

/** Two marks as one: the numbers add up, the same reason shows once. */
const both = (a: Mark, b: Mark): Mark => {
	const why = [...new Set([...(a.why ?? []), ...(b.why ?? [])])];
	return {
		claim: a.claim || b.claim,
		count: a.count + b.count,
		...(why.length > 0 ? { why } : {}),
	};
};

/** A tab from before the last deploy may get sections it does not know. */
const known = (sections: readonly SectionNews[]) =>
	sections.filter((one) => one.id in NEWS_HREF);

/** What waits in a section, each reason on the page where it is done. */
const waiting = (one: SectionNews): { href: string; mark: Mark }[] => {
	const todo = one.todo ?? [];
	if (todo.length === 0) {
		return one.claim
			? [{ href: NEWS_HREF[one.id], mark: { claim: true, count: 0 } }]
			: [];
	}
	return todo.map(({ kind }) => {
		const reason = NEWS_TODO[kind] as
			| (typeof NEWS_TODO)[typeof kind]
			| undefined;
		return {
			href: reason?.href ?? NEWS_HREF[one.id],
			mark: { claim: true, count: 0, why: reason ? [reason.text] : [] },
		};
	});
};

/** One mark for whole sections, for a tab that shows several (#1869). */
export const markOfSections = (sections: readonly SectionNews[]): Mark =>
	known(sections)
		.flatMap((one) => [
			...waiting(one).map(({ mark }) => mark),
			counted(one.count, NEWS_COUNTED[one.id]),
		])
		// What waits comes first: it is why the mark is a "!".
		.sort((a, b) => Number(b.claim) - Number(a.claim))
		.reduce(both, NO_MARK);

/**
 * The mark of each page: the sections' news, and your new items (#226).
 * `placeOf` says which entry shows a page that has none of its own.
 */
export function marksByHref(
	news: News | undefined,
	newItems: number,
	placeOf: (href: string) => string = (href) => href
): ReadonlyMap<string, Mark> {
	const marks = new Map<string, Mark>();
	const add = (href: string, mark: Mark) => {
		const place = placeOf(href);
		marks.set(place, both(marks.get(place) ?? NO_MARK, mark));
	};
	const sections = known(news?.sections ?? []);
	for (const { href, mark } of sections.flatMap(waiting)) {
		add(href, mark);
	}
	// Several sections can live on one page (offers, answers and sales).
	for (const { count, id } of sections) {
		if (count > 0) {
			add(NEWS_HREF[id], counted(count, NEWS_COUNTED[id]));
		}
	}
	if (newItems > 0) {
		add(
			"/inventory",
			counted(newItems, [
				"new item in your inventory",
				"new items in your inventory",
			])
		);
	}
	return marks;
}

/** One mark for several entries; a page listed twice counts once. */
export function sumMarks(
	entries: readonly MarkedEntry[],
	marks: ReadonlyMap<string, Mark>
): Mark {
	let sum = NO_MARK;
	for (const href of new Set(entries.flatMap(hrefsOf))) {
		const mark = marks.get(href);
		if (mark) {
			sum = both(sum, mark);
		}
	}
	return sum;
}

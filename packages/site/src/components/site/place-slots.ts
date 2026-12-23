// Where a dragged row of the Customise list (place-list.tsx) can land, kept
// apart from React so it can be tested. Every landing spot is a line under
// some row: "behind that row", or "first in the list that starts there".

/** One row of the list, top to bottom. */
export interface PlaceRow {
	/** The place this row holds its subitems in, also without any. */
	group?: string;
	/** The item's id; a heading's is the place it names. */
	id: string;
	kind: "heading" | "item";
	/** 1 for a subitem, under its open main item. */
	level: 0 | 1;
	/** Its subitems are rows of the list too. */
	open?: boolean;
	/** Its subitems, in order, also while it is shut. */
	pages?: readonly string[];
	/** The place the row is in; a heading's is the place it names. */
	place: string;
}

export interface PlaceSlot {
	/** The item it lands behind; null for the first spot of the place. */
	after: string | null;
	/** Lands under this main item, behind the subitems it has. */
	into?: string;
	level: 0 | 1;
	place: string;
	/** The row (rowKey) whose bottom edge the landing line sits on. */
	under: string;
}

/** Top and bottom of a row, in px from the top of the list. */
export interface RowBox {
	bottom: number;
	top: number;
}

export type Fits = (id: string, place: string) => boolean;

export const rowKey = (row: Pick<PlaceRow, "id" | "kind">) =>
	row.kind === "heading" ? `#${row.id}` : row.id;

/** A dragged main item takes its open subitems along. */
const others = (rows: readonly PlaceRow[], id: string) => {
	const own = rows.find((row) => row.kind === "item" && row.id === id);
	return rows.filter(
		(row) =>
			row.kind === "heading" ||
			(row.id !== id && (!own?.group || row.place !== own.group))
	);
};

/** Every spot `id` can land on, top to bottom, the one it is on included. */
export function slotsFor(
	rows: readonly PlaceRow[],
	id: string,
	fits: Fits
): PlaceSlot[] {
	const list = others(rows, id);
	const out: PlaceSlot[] = [];
	list.forEach((row, index) => {
		const under = rowKey(row);
		if (row.kind === "heading") {
			if (fits(id, row.id)) {
				out.push({ after: null, level: 0, place: row.id, under });
			}
			return;
		}
		if (row.group && row.open && fits(id, row.group)) {
			out.push({ after: null, level: 1, place: row.group, under });
		}
		if (!(row.group && row.open) && fits(id, row.place)) {
			out.push({ after: row.id, level: row.level, place: row.place, under });
		}
		// An open main item ends here: behind it, back on the first level.
		const next = list[index + 1];
		const parent = list.findLast(
			(other, at) => at <= index && other.kind === "item" && other.level === 0
		);
		const ends = parent?.group && parent.open && next?.level !== 1;
		if (ends && fits(id, parent.place)) {
			out.push({ after: parent.id, level: 0, place: parent.place, under });
		}
	});
	return out;
}

/** The item right before `id` in its own place, and that place. */
function spotOf(rows: readonly PlaceRow[], id: string) {
	const index = rows.findIndex((row) => row.kind === "item" && row.id === id);
	const place = rows[index]?.place;
	const before = rows
		.slice(0, Math.max(index, 0))
		.findLast((row) => row.kind === "item" && row.place === place);
	return { after: before?.id ?? null, index, place };
}

/** The spot `id` is on now. */
export function slotNow(
	rows: readonly PlaceRow[],
	id: string,
	slots: readonly PlaceSlot[]
): number {
	const now = spotOf(rows, id);
	return slots.findIndex(
		(slot) => slot.place === now.place && slot.after === now.after
	);
}

/** Under main item `main`, behind the subitems it has. */
export function slotUnder(
	main: PlaceRow | undefined,
	id: string,
	fits: Fits
): PlaceSlot | null {
	if (!main?.group || main.id === id || !fits(id, main.group)) {
		return null;
	}
	return {
		after: main.pages?.findLast((page) => page !== id) ?? null,
		into: main.id,
		level: 1,
		place: main.group,
		under: rowKey(main),
	};
}

/** One level in: a main item goes under the main item above it. */
export function slotIn(
	rows: readonly PlaceRow[],
	id: string,
	fits: Fits
): PlaceSlot | null {
	const { index } = spotOf(rows, id);
	if (rows[index]?.level !== 0) {
		return null;
	}
	return slotUnder(
		rows.slice(0, index).findLast((row) => row.level === 0),
		id,
		fits
	);
}

/** One level out: a subitem becomes a main item, behind the one it was under. */
export function slotOut(
	rows: readonly PlaceRow[],
	id: string,
	fits: Fits
): PlaceSlot | null {
	const own = rows[spotOf(rows, id).index];
	const main = rows.find((row) => row.group === own?.place);
	return main && own?.level === 1 && fits(id, main.place)
		? { after: main.id, level: 0, place: main.place, under: rowKey(main) }
		: null;
}

/** A spot and the height of its landing line. */
export interface Landing {
	line: number;
	slot: PlaceSlot;
}

/** Where a row is held: its height, and pulled right (1) or left (-1). */
export interface Aim {
	pull: -1 | 0 | 1;
	y: number;
}

/** The row whose bottom edge is nearest; a row's own box is "stay here". */
function rowAbove(
	rows: readonly PlaceRow[],
	boxes: ReadonlyMap<string, RowBox>,
	id: string,
	y: number
): PlaceRow | undefined {
	const own = boxes.get(id);
	const before = rows[spotOf(rows, id).index - 1];
	let best: PlaceRow | undefined;
	let least = Number.POSITIVE_INFINITY;
	for (const row of others(rows, id)) {
		const line = boxes.get(rowKey(row))?.bottom ?? Number.POSITIVE_INFINITY;
		const away =
			row === before && own
				? Math.max(own.top - y, y - own.bottom, 0)
				: Math.abs(line - y);
		if (away < least) {
			least = away;
			best = row;
		}
	}
	return best;
}

/** The two spots at the bottom of `row`, the one at the asked level first. */
function landingsAt(
	rows: readonly PlaceRow[],
	boxes: ReadonlyMap<string, RowBox>,
	id: string,
	{ main, pull, row }: { main: PlaceRow; pull: Aim["pull"]; row: PlaceRow },
	fits: Fits
): (Landing | null)[] {
	const under = rowKey(row);
	const lineOf = (key: string) => boxes.get(key)?.bottom ?? 0;
	const list = others(rows, id);
	const between = list[list.indexOf(row) + 1]?.level === 1;
	const own = rows[spotOf(rows, id).index]?.level ?? 0;
	const straight = between ? 1 : own;
	const level = pull === 0 ? straight : Number(pull > 0);

	const after = row.level === 1 ? row.id : null;
	const inner: PlaceSlot | null = main.open
		? { after, level: 1, place: main.group ?? "", under }
		: slotUnder(main, id, fits);
	// Behind the main item is below the last subitem that shows.
	const last = rows.findLast((other) => other.place === main.group) ?? main;
	const outer: PlaceSlot = {
		after: main.id,
		level: 0,
		place: main.place,
		under: rowKey(last),
	};
	const landings = [
		inner && { line: lineOf(under), slot: inner },
		{ line: lineOf(outer.under), slot: outer },
	];
	return level === 0 ? landings.reverse() : landings;
}

/**
 * The spot for a held row: the nearest line gives the height, the pull gives
 * the level. Held straight, a row keeps its level, except between two subitems,
 * where there is only one. Pulled right it goes under the main item above the
 * line, pulled left behind it. Null leaves the row where it is.
 */
export function slotAt(
	rows: readonly PlaceRow[],
	boxes: ReadonlyMap<string, RowBox>,
	id: string,
	{ pull, y }: Aim,
	fits: Fits
): Landing | null {
	const now = spotOf(rows, id);
	const row = rowAbove(rows, boxes, id, y);
	if (!row) {
		return null;
	}
	const under = rowKey(row);
	const main =
		row.level === 1 ? rows.find((other) => other.group === row.place) : row;
	const line = boxes.get(under)?.bottom ?? 0;
	const landings: (Landing | null)[] =
		row.kind === "heading" || !main
			? [{ line, slot: { after: null, level: 0, place: row.id, under } }]
			: landingsAt(rows, boxes, id, { main, pull, row }, fits);
	const landing = landings.find((x) => x && fits(id, x.slot.place)) ?? null;
	const stays =
		landing?.slot.place === now.place && landing?.slot.after === now.after;
	return stays ? null : landing;
}

/** A place of the list with its heading. */
export interface PlaceHeading {
	id: string;
	title: string;
}

/** The list top to bottom: each heading, its items, and the open subitems. */
export function placeRows(
	headings: readonly PlaceHeading[],
	itemsOf: (place: string) => readonly string[],
	groupOf: (id: string) => string | undefined,
	open: ReadonlySet<string>
): PlaceRow[] {
	return headings.flatMap(({ id: place }) => [
		{ id: place, kind: "heading" as const, level: 0 as const, place },
		...itemsOf(place).flatMap((id): PlaceRow[] => {
			const group = groupOf(id);
			if (!group) {
				return [{ id, kind: "item", level: 0, place }];
			}
			const pages = itemsOf(group);
			const isOpen = pages.length > 0 && open.has(id);
			return [
				{ group, id, kind: "item", level: 0, open: isOpen, pages, place },
				...(isOpen ? pages : []).map(
					(page): PlaceRow => ({
						id: page,
						kind: "item",
						level: 1,
						place: group,
					})
				),
			];
		}),
	]);
}

// Lists the Mission Maker puts in order (#1303): waves, squads and the robots
// of a squad, moved by drag, by button or by key.

/** A list with one item moved to `to`, kept inside the list. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
	const next = [...list];
	const [item] = next.splice(from, 1);
	if (item !== undefined) {
		next.splice(Math.max(0, to), 0, item);
	}
	return next;
}

/** A list with `item` put right after index `at`. */
export function insertAfter<T>(list: readonly T[], at: number, item: T): T[] {
	return [...list.slice(0, at + 1), item, ...list.slice(at + 1)];
}

const KEY_PLACES: Readonly<
	Record<string, (at: number, last: number) => number>
> = {
	ArrowDown: (at) => at + 1,
	ArrowLeft: (at) => at - 1,
	ArrowRight: (at) => at + 1,
	ArrowUp: (at) => at - 1,
	End: (_, last) => last,
	Home: () => 0,
};

/** Where a key on a grip sends item `at` of `count`; null when nowhere. */
export function keyPlace(
	key: string,
	at: number,
	count: number
): number | null {
	const last = count - 1;
	const to = KEY_PLACES[key]?.(at, last);
	return to === undefined || to === at || to < 0 || to > last ? null : to;
}

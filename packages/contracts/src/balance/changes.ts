// What a version of a balance list does to its weapons (#1706). Pure.
import { balanceBase, baseWeapon } from "./base";
import {
	BAN,
	type BalanceAttribute,
	type BalanceChange,
	type BalanceDiff,
	type BalanceListId,
	type BalanceWeapon,
	LINE_TEXT,
} from "./lists";

/** The value to compare by: "0.50" is 0.5, a text is what it is. */
export const plainValue = ({ name, value }: BalanceAttribute): string =>
	name === LINE_TEXT ? value : String(Number(value));

const sorted = (attributes: readonly BalanceAttribute[]) =>
	attributes
		.map((row) => `${row.name.toLowerCase()}=${plainValue(row)}`)
		.sort()
		.join("|");

/** Whether two weapons do the same, whatever the order of their attributes. */
export const sameAttributes = (
	a: readonly BalanceAttribute[],
	b: readonly BalanceAttribute[]
): boolean => sorted(a) === sorted(b);

/** The list with a version's changes in it, in file order. */
export function balanceWeapons(
	list: BalanceListId,
	changes: readonly BalanceChange[]
): BalanceWeapon[] {
	const byId = new Map(changes.map((change) => [change.id, change]));
	return balanceBase(list).map((weapon) => ({
		...weapon,
		attributes: byId.get(weapon.id)?.attributes ?? weapon.attributes,
	}));
}

/** The attributes a weapon has with these changes; null: not in the list. */
export function attributesOf(
	list: BalanceListId,
	changes: readonly BalanceChange[],
	id: string
): BalanceAttribute[] | null {
	const weapon = baseWeapon(list, id);
	if (!weapon) {
		return null;
	}
	return (
		changes.find((change) => change.id === id)?.attributes ?? weapon.attributes
	);
}

/** The changes with one weapon set; one equal to the file is left out. */
export function withChange(
	list: BalanceListId,
	changes: readonly BalanceChange[],
	change: BalanceChange
): BalanceChange[] {
	const rest = changes.filter(({ id }) => id !== change.id);
	const base = baseWeapon(list, change.id);
	return !base || sameAttributes(base.attributes, change.attributes)
		? rest
		: [...rest, change];
}

/** The weapons that differ between two versions, in file order. */
export function balanceDiffs(
	list: BalanceListId,
	before: readonly BalanceChange[],
	after: readonly BalanceChange[]
): BalanceDiff[] {
	const old = balanceWeapons(list, before);
	return balanceWeapons(list, after).flatMap(({ attributes, id, name }, i) => {
		const was = old[i]?.attributes ?? [];
		return sameAttributes(was, attributes)
			? []
			: [{ after: attributes, before: was, id, name }];
	});
}

export interface AttributeDiff {
	/** null: the weapon does not have it any more. */
	after: string | null;
	/** null: the weapon did not have it. */
	before: string | null;
	name: string;
}

/** One line per attribute, old and new beside each other. */
export function attributeDiffs(
	before: readonly BalanceAttribute[],
	after: readonly BalanceAttribute[]
): AttributeDiff[] {
	const next = new Map(
		after.map(({ name, value }) => [name.toLowerCase(), value])
	);
	const had = new Set(before.map(({ name }) => name.toLowerCase()));
	return [
		...before.map(({ name, value }) => ({
			after: next.get(name.toLowerCase()) ?? null,
			before: value,
			name,
		})),
		...after
			.filter(({ name }) => !had.has(name.toLowerCase()))
			.map(({ name, value }) => ({ after: value, before: null, name })),
	];
}

/** Whether the line is a change: a value rewritten as "0.50" is not. */
export const isChanged = ({ after, before, name }: AttributeDiff): boolean =>
	after === null ||
	before === null ||
	plainValue({ name, value: after }) !== plainValue({ name, value: before });

const SPACES = /\s+/gu;

/** "damage bonus 11 to 8", "bleeding duration removed", "banned", a new text */
export function diffText({ after, before, name }: AttributeDiff): string {
	if (name === BAN.name) {
		return after === null ? "allowed again" : "banned";
	}
	if (name === LINE_TEXT) {
		return (after ?? "").replaceAll(SPACES, " ");
	}
	if (after === null) {
		return `${name} removed`;
	}
	return before === null
		? `${name} ${after} added`
		: `${name} ${before} to ${after}`;
}

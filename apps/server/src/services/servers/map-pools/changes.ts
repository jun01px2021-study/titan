// What a save of a map pool changed, in words: the version list of the editor
// and the staff log show the same sentence.
import {
	type PoolCategory,
	type PoolMap,
	type PoolOption,
	type PoolType,
	poolEntryKey,
	poolEntryLabel,
} from "@hype/contracts/staff-map-pools";

interface PoolContent {
	categories?: readonly PoolCategory[];
	description: string;
	maps: readonly PoolMap[];
	name: string;
	type?: PoolType;
}

const NAMES_SHOWN = 5;

function names(list: readonly string[]): string {
	const shown = list.slice(0, NAMES_SHOWN).join(", ");
	const rest = list.length - NAMES_SHOWN;
	return rest > 0 ? `${shown} and ${rest} more` : shown;
}

const maps = (list: readonly string[]) =>
	`${list.length === 1 ? "map" : `${list.length} maps:`} ${names(list)}`;

/** Pools saved before groups came have none. */
interface Entry {
	group?: string;
	map: string;
}
const keyOf = (entry: Entry) =>
	poolEntryKey({ group: entry.group ?? "", map: entry.map });
const labelOf = (entry: Entry) =>
	poolEntryLabel({ group: entry.group ?? "", map: entry.map });

const keysOf = (list: readonly PoolMap[]) => list.map(keyOf);

const offKey = (entry: PoolMap) =>
	entry.offMissions
		.map((name) => name.toLowerCase())
		.toSorted()
		.join("\n");

interface Extras {
	note?: string;
	off?: boolean;
	options?: readonly PoolOption[];
}

const optionsKey = ({ options }: Extras) =>
	(options ?? []).map(({ key, value }) => `${key}\n${value}`).join("\n");

/** What changed on maps or categories that are in both versions. */
function extrasChanges<T extends Extras>(
	pairs: readonly (readonly [T, T])[],
	label: (item: T) => string
): string[] {
	const list = (changed: (was: T, is: T) => boolean) =>
		names(pairs.filter(([a, b]) => changed(a, b)).map(([, b]) => label(b)));
	const off = list((was, is) => Boolean(!was.off && is.off));
	const on = list((was, is) => Boolean(was.off && !is.off));
	const options = list((was, is) => optionsKey(was) !== optionsKey(is));
	const notes = list((was, is) => (was.note ?? "") !== (is.note ?? ""));
	return [
		off && `switched off ${off}`,
		on && `switched on ${on}`,
		options && `changed the options of ${options}`,
		notes && `changed the note of ${notes}`,
	].filter(Boolean);
}

const isPair = <T>(
	pair: readonly [T | undefined, T]
): pair is readonly [T, T] => pair[0] !== undefined;

const quoted = (list: readonly string[]) =>
	`${list.length === 1 ? "category" : `${list.length} categories:`} ${names(list)}`;

/** Categories are told apart by name: a new name is a new category. */
function categoryChanges(before: PoolContent, after: PoolContent): string[] {
	const was = before.categories ?? [];
	const is = after.categories ?? [];
	const old = new Map(was.map((category) => [category.name, category]));
	const now = new Set(is.map(({ name }) => name));
	const added = is.map(({ name }) => name).filter((name) => !old.has(name));
	const removed = was.map(({ name }) => name).filter((name) => !now.has(name));
	const kept = was.map(({ name }) => name).filter((name) => now.has(name));
	const keptNow = is.map(({ name }) => name).filter((name) => old.has(name));
	const pairs = is
		.map((category) => [old.get(category.name), category] as const)
		.filter(isPair);
	return [
		added.length > 0 ? `added ${quoted(added)}` : "",
		removed.length > 0 ? `removed ${quoted(removed)}` : "",
		kept.join("\n") === keptNow.join("\n")
			? ""
			: "changed the order of the categories",
		...extrasChanges(pairs, ({ name }) => `category ${name}`),
	];
}

const TYPE_WORDS: Record<PoolType, string> = {
	multimod: "made it a Multi-Mod pool",
	rotation: "made it a rotation",
};

const typeOf = ({ type }: PoolContent): PoolType => type ?? "rotation";

/** Empty when the two versions are the same. */
export function describePoolChange(
	before: PoolContent,
	after: PoolContent
): string {
	const old = new Map(before.maps.map((m) => [keyOf(m), m]));
	const now = new Set(keysOf(after.maps));
	const added = after.maps.filter((m) => !old.has(keyOf(m)));
	const removed = before.maps.filter((m) => !now.has(keyOf(m)));
	const kept = keysOf(before.maps).filter((key) => now.has(key));
	const keptNow = keysOf(after.maps).filter((key) => old.has(key));
	const missions = after.maps.filter((m) => {
		const was = old.get(keyOf(m));
		return was ? offKey(was) !== offKey(m) : m.offMissions.length > 0;
	});
	const pairs = after.maps
		.map((entry) => [old.get(keyOf(entry)), entry] as const)
		.filter(isPair);
	const parts = [
		before.name === after.name ? "" : `renamed to "${after.name}"`,
		before.description === after.description ? "" : "changed the description",
		typeOf(before) === typeOf(after) ? "" : TYPE_WORDS[typeOf(after)],
		...categoryChanges(before, after),
		added.length > 0 ? `added ${maps(added.map(labelOf))}` : "",
		removed.length > 0 ? `removed ${maps(removed.map(labelOf))}` : "",
		kept.join("\n") === keptNow.join("\n") ? "" : "changed the order",
		missions.length > 0
			? `changed the missions of ${names(missions.map(labelOf))}`
			: "",
		...extrasChanges(pairs, labelOf),
	];
	return parts.filter(Boolean).join("; ");
}

// The lists as the config files have them (#1706). The JSON is made by
// `bun run balance:base` (scripts/game/balance-base.ts): never edit it by hand.
import x1000 from "./base/x1000.json";
import type { BalanceListId, BalanceWeapon } from "./lists";

const LINES: Record<BalanceListId, readonly string[]> = { x1000 };

function read(line: string): BalanceWeapon {
	const [name = "", keys = "", ...attributes] = line.split(" | ");
	const ids = keys.split(",");
	return {
		attributes: attributes.map((row) => {
			const at = row.lastIndexOf("=");
			return { name: row.slice(0, at), value: row.slice(at + 1) };
		}),
		id: ids[0] ?? "",
		keys: ids,
		name,
	};
}

const lists = new Map<BalanceListId, readonly BalanceWeapon[]>();

/** Every weapon of the list as its file has it, in file order. */
export function balanceBase(list: BalanceListId): readonly BalanceWeapon[] {
	const known = lists.get(list);
	if (known) {
		return known;
	}
	const weapons = LINES[list].map(read);
	lists.set(list, weapons);
	return weapons;
}

/** The weapon of this id in the file; undefined when the list has no such one. */
export const baseWeapon = (
	list: BalanceListId,
	id: string
): BalanceWeapon | undefined =>
	balanceBase(list).find((weapon) => weapon.id === id);

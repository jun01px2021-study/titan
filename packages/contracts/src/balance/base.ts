// The lists as the config files have them (#1706). The JSON is made by
// `bun run balance:base` (scripts/game/balance-base.ts): never edit it by hand.
// The subtitles are not in here, they are long: ./subtitles.ts adds them.
import ff2 from "./base/ff2.json";
import maBans from "./base/ma-bans.json";
import x10 from "./base/x10.json";
import x1000 from "./base/x1000.json";
import x1000Mvm from "./base/x1000-mvm.json";
import x1000Pvp from "./base/x1000-pvp.json";
import type { BalanceListId, BalanceWeapon } from "./lists";
import { WEAPON_NAMES } from "./names";

const LINES: Partial<Record<BalanceListId, readonly string[]>> = {
	ff2,
	"ma-bans": maBans,
	x10,
	x1000,
	"x1000-mvm": x1000Mvm,
	"x1000-pvp": x1000Pvp,
};

function read(line: string): BalanceWeapon {
	const [name = "", keys = "", ...attributes] = line.split(" | ");
	const ids = keys.split(",");
	const id = ids[0] ?? "";
	return {
		attributes: attributes.map((row) => {
			const at = row.lastIndexOf("=");
			return { name: row.slice(0, at), value: row.slice(at + 1) };
		}),
		id,
		keys: ids,
		name: WEAPON_NAMES[id] ?? name,
	};
}

const lists = new Map<BalanceListId, readonly BalanceWeapon[]>();

/** Puts in a list that is loaded on its own; see ./subtitles.ts. */
export function addBase(
	list: BalanceListId,
	weapons: readonly BalanceWeapon[]
): void {
	lists.set(list, weapons);
}

/** Every weapon of the list as its file has it, in file order. */
export function balanceBase(list: BalanceListId): readonly BalanceWeapon[] {
	const known = lists.get(list);
	if (known) {
		return known;
	}
	const lines = LINES[list];
	if (!lines) {
		throw new Error(`The list ${list} is not loaded: call loadSubtitles()`);
	}
	const weapons = lines.map(read);
	lists.set(list, weapons);
	return weapons;
}

/** The weapon of this id in the file; undefined when the list has no such one. */
export const baseWeapon = (
	list: BalanceListId,
	id: string
): BalanceWeapon | undefined =>
	balanceBase(list).find((weapon) => weapon.id === id);

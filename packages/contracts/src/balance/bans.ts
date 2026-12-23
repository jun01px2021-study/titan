// The banned weapons of a ban list, with the reason players read (#1706). Pure.
import { BASE_BANS } from "./base-bans";
import { balanceWeapons } from "./changes";
import { type BalanceChange, type BalanceListId, isBanned } from "./lists";

/** For a ban nobody wrote a reason for. */
const NO_REASON = "Staff turned it off here.";

export interface BalanceBan {
	id: string;
	/** Item ids of the weapon and its skins. */
	keys: string[];
	name: string;
	reason: string;
	/** The report behind a ban from before the website had the list. */
	source: string | null;
}

/** Every weapon that is banned with these changes, in the order of the list. */
export function balanceBans(
	list: BalanceListId,
	changes: readonly BalanceChange[]
): BalanceBan[] {
	const reasons = new Map(changes.map(({ id, reason }) => [id, reason]));
	return balanceWeapons(list, changes)
		.filter(({ attributes }) => isBanned(attributes))
		.map(({ id, keys, name }) => {
			const own = reasons.get(id);
			const base = own ? undefined : BASE_BANS[id];
			return {
				id,
				keys,
				name,
				reason: own || base?.reason || NO_REASON,
				source: base?.source ?? null,
			};
		});
}

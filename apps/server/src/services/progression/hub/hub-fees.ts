// What a contract card says about money the player can lose: the drop fee, the
// late fee and the entry fee (#214). The amounts come from the same helpers
// the game handlers and the overdue sweep use.
import type { HubContract } from "@hype/contracts/contracts-hub";
import { contractHasFees, contractOverdueFeeCents } from "@hype/game-contract";

import { entryFeeOf } from "../../game/challenges-contracts/contract-entry-fee";
import { dropFeeCents } from "../../game/challenges-contracts/contract-fees";
import {
	type ContractInfo,
	runClock,
} from "../../game/challenges-contracts/contract-info";

/** What dropping it will cost: at the start, and once the time limit is over. */
export function dropFeesOf(info: ContractInfo): HubContract["dropFees"] {
	if (!contractHasFees(info.category)) {
		return;
	}
	const taken = new Date(0);
	const { deadline } = runClock(taken, info);
	return {
		overdueCents: dropFeeCents(
			taken,
			info,
			new Date(deadline.getTime() + 1000)
		),
		startCents: dropFeeCents(taken, info, taken),
	};
}

export const lateFeeOf = (info: ContractInfo) =>
	contractHasFees(info.category) ? contractOverdueFeeCents(info.level) : 0;

/** The entry fee of a contract (the price) or of a run (what was paid; gone once returned). */
export function entryFeeParts(
	stored:
		| {
				amount?: number | null;
				currency?: string | null;
				refundedAt?: Date | null;
		  }
		| null
		| undefined
): Pick<HubContract, "entryFee"> {
	const entryFee = stored?.refundedAt ? undefined : entryFeeOf(stored);
	return entryFee ? { entryFee } : {};
}

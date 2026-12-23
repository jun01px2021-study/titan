// What leaving a contract costs: the abandon handler takes it, the hub shows it.
import { contractAbandonFeeCents, contractHasFees } from "@hype/game-contract";

import { type ContractInfo, runClock } from "./contract-info";

/** What dropping a run costs at `at` (side contracts: nothing). */
export function dropFeeCents(
	acceptedAt: Date,
	info: Pick<ContractInfo, "category" | "level" | "timeLimit">,
	at: Date
): number {
	if (!contractHasFees(info.category)) {
		return 0;
	}
	const { deadline } = runClock(acceptedAt, info);
	const secondsLeft = Math.floor((deadline.getTime() - at.getTime()) / 1000);
	return contractAbandonFeeCents(secondsLeft, info.level);
}

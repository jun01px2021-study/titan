import type { PlayerContractSummary } from "@hype/contracts/player-contracts";

import { JobCard } from "@/components/player-contracts/job-card";
import { SIDE_TITLE } from "@/components/site/section-title";

/**
 * The Workshop contracts of the event (#1148), as the same cards the board
 * shows; each opens the contract, where players see how to take it.
 */
export function EventContracts({
	contracts,
}: {
	contracts: PlayerContractSummary[];
}) {
	return (
		<section aria-labelledby="event-contracts" className="space-y-3">
			<h2 className={SIDE_TITLE} id="event-contracts">
				Contracts
			</h2>
			<ul className="grid gap-3 xl:grid-cols-2">
				{contracts.map((contract) => (
					<li className="min-w-0" key={contract.id}>
						<JobCard job={contract} />
					</li>
				))}
			</ul>
		</section>
	);
}

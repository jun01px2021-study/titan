// A task as its sentence, with what a bonus pays on top (#1795).
import type { PlayerContractTask } from "@hype/contracts/player-contracts";

import { CurrencyAmount } from "@/components/core/currency-amount";

import { taskSentence } from "./format";

export function TaskText({ task }: { task: PlayerContractTask }) {
	return (
		<>
			{taskSentence(task)}
			{task.bonusCents ? (
				<>
					{" "}
					<CurrencyAmount
						amount={task.bonusCents}
						className="font-semibold"
						currency="credits"
						sign="+"
					/>
				</>
			) : null}
		</>
	);
}

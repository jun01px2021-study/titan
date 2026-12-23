"use client";

// The objective of a daily contract (#1699): the sentence of the contract
// designer, with its pickers. One the pickers cannot show in full (an old
// contract) stays as it is until staff choose a new one.
import { dailyGoalRange } from "@hype/contracts/daily-contract-rules";
import type { PlayerContractOptions } from "@hype/contracts/player-contracts";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { useId } from "react";

import { Field } from "@/components/challenges/factory/shared";
import { Note } from "@/components/events/event-contract-lists";
import { TaskLine } from "@/components/player-contracts/designer/task-line";

import { blankTask, type DailyDraft } from "./daily-draft";

export function DailyObjective({
	canKeep,
	draft,
	onChange,
	options,
}: {
	/** The contract came with an objective the pickers cannot show. */
	canKeep: boolean;
	draft: DailyDraft;
	onChange: (patch: Partial<DailyDraft>) => void;
	options: PlayerContractOptions;
}) {
	const id = useId();
	if (draft.task) {
		return (
			<div className="space-y-1.5">
				<p className="font-medium text-sm">Objective and goal</p>
				<TaskLine
					index={0}
					modules={options.modules}
					numbered={false}
					onChange={(task) => onChange({ task })}
					onRemove={null}
					options={{ ...options, servers: [] }}
					paces={false}
					runLimitHours={dailyGoalRange}
					task={draft.task}
				/>
				{canKeep ? (
					<Button
						onClick={() => onChange({ task: null })}
						size="sm"
						variant="ghost"
					>
						Keep the old objective
					</Button>
				) : null}
			</div>
		);
	}
	const blank = blankTask(options.modules);
	return (
		<div className="space-y-3">
			{canKeep ? (
				<Field
					hint="The objective stays as it is: the card shows it."
					htmlFor={`${id}-goal`}
					label="Goal"
				>
					<Input
						className="max-w-40 tabular-nums"
						id={`${id}-goal`}
						inputMode="numeric"
						onChange={(e) =>
							onChange({ goal: e.target.value.replace(/\D/g, "") })
						}
						value={draft.goal}
					/>
				</Field>
			) : null}
			{blank ? (
				<Button
					onClick={() =>
						onChange({ task: { ...blank, goal: draft.goal || blank.goal } })
					}
					size="sm"
					variant="secondary"
				>
					Choose a new objective
				</Button>
			) : (
				<Note>The game offers no objectives right now. Try again later.</Note>
			)}
		</div>
	);
}

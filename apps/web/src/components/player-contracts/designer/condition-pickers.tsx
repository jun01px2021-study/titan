"use client";

// The parts of a task sentence (./task-line) that say when it counts (#1003):
// "[At any time] get" or "[After task 1] get", "[in one life]" stacked on a
// time, and the switch that makes the task a bonus.
import {
	PLAYER_CONTRACT_PACE_DURINGS,
	PLAYER_CONTRACT_PACES,
	type PlayerContractPaceDuring,
} from "@hype/contracts/player-contract-rules";
import { Checkbox } from "@hype/ui/components/checkbox";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import type { PaceDraft } from "./draft";
import { PICKER } from "./target-picker";

export const Word = ({ children }: { children: ReactNode }) => (
	<span className="text-muted-foreground">{children}</span>
);

/** "Get", or from the second task on "[At any time] get". */
export function Start({
	after,
	canWait,
	index,
	onChange,
}: {
	after: boolean;
	canWait: boolean;
	index: number;
	onChange: (after: boolean) => void;
}) {
	if (!canWait) {
		return <Word>Get</Word>;
	}
	return (
		<>
			<OptionSelect
				aria-label={`Task ${index + 1} order`}
				className={cn(PICKER, "max-w-48")}
				onValueChange={(v) => onChange(v === "after")}
				options={[
					{ label: "At any time", value: "" },
					{ label: `After task ${index}`, value: "after" },
				]}
				value={after ? "after" : ""}
			/>
			<Word>get</Word>
		</>
	);
}

const DURINGS = [
	{ label: "in any number of lives", value: "" },
	...PLAYER_CONTRACT_PACE_DURINGS.map((id) => ({
		label: PLAYER_CONTRACT_PACES[id].label,
		value: id,
	})),
];

/** "[in one life]" next to a time; nothing for a pace without one. */
export function DuringPicker({
	index,
	onChange,
	pace: { during, within },
}: {
	index: number;
	onChange: (pace: Omit<PaceDraft, "count">) => void;
	pace: PaceDraft;
}) {
	if (PLAYER_CONTRACT_PACES[within].seconds === 0) {
		return null;
	}
	return (
		<OptionSelect
			aria-label={`Task ${index + 1} lives`}
			className={cn(PICKER, "max-w-48")}
			onValueChange={(v) => {
				const next = v as PlayerContractPaceDuring | "";
				onChange({ ...(next ? { during: next } : {}), within });
			}}
			options={DURINGS}
			value={during ?? ""}
		/>
	);
}

/** Makes the task a bonus, and says what that means while it is one. */
export function BonusSwitch({
	bonus,
	index,
	onChange,
}: {
	bonus: boolean;
	index: number;
	onChange: (bonus: boolean) => void;
}) {
	const id = `task-bonus-${index}`;
	return (
		<div className="mt-2 ml-6 flex w-fit items-start gap-2 text-sm">
			<Checkbox
				checked={bonus}
				className="mt-0.5"
				id={id}
				onCheckedChange={(checked) => onChange(checked === true)}
			/>
			<label className="cursor-pointer leading-snug" htmlFor={id}>
				Bonus task
				{bonus ? (
					<span className="block text-muted-foreground text-xs">
						The contract is done without it. It pays nothing extra and counts
						until the last needed task is done.
					</span>
				) : null}
			</label>
		</div>
	);
}

"use client";

import { useId } from "react";

import { TOUCH_ROW } from "@/components/mvm/touch";
import { Choice } from "@/components/tf2/choice";

/** One option of a Randomize menu (#1660): a label and its choices. */
export function RollChoices<T extends string>({
	choices,
	label,
	onChange,
	value,
}: {
	choices: readonly { id: T; name: string }[];
	label: string;
	onChange: (value: T) => void;
	value: T;
}) {
	const id = useId();
	return (
		<div className="space-y-1.5">
			<p className="font-medium text-muted-foreground text-xs" id={id}>
				{label}
			</p>
			<fieldset aria-labelledby={id} className="flex flex-wrap gap-1">
				{choices.map((choice) => (
					<Choice
						className={`h-8 bg-muted px-2.5 text-sm ${TOUCH_ROW}`}
						key={choice.id}
						on={choice.id === value}
						onClick={() => onChange(choice.id)}
					>
						{choice.name}
					</Choice>
				))}
			</fieldset>
		</div>
	);
}

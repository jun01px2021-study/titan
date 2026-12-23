"use client";

// A condition of a robot or player (#1618): its name in plain words on a
// button that opens the search.

import {
	type ConditionInfo,
	conditionInfo,
} from "@hype/contracts/mvm/catalog/conditions";
import { Button } from "@hype/ui/components/button";
import { SearchIcon } from "lucide-react";
import { useId, useState } from "react";

import { ConditionPicker } from "./condition-picker";
import { FieldLabel, type FieldLook } from "./field-label";
import { OptionIcon } from "./look";

export function ConditionField({
	onPick,
	onType,
	value,
	...look
}: FieldLook & {
	onPick: (info: ConditionInfo) => void;
	/** Takes a name or number the list does not have. */
	onType?: (text: string) => void;
	/** Its name or number. */
	value: string;
}) {
	const id = useId();
	const [open, setOpen] = useState(false);
	const info = conditionInfo(value);
	return (
		<div className="grid min-w-0 content-start gap-1.5">
			<FieldLabel {...look} htmlFor={id} />
			<Button
				className="h-10 pointer-coarse:h-11 min-w-0 justify-start gap-2 px-2 max-sm:h-11"
				id={id}
				onClick={() => setOpen(true)}
				variant="outline"
			>
				{info ? <OptionIcon group={info.group} /> : null}
				<span className="min-w-0 flex-1 truncate text-left">
					{info?.label ?? (value.trim() || "Pick a condition")}
				</span>
				{info ? (
					<span className="text-muted-foreground text-xs tabular-nums">
						{info.number}
					</span>
				) : null}
				<SearchIcon className="text-muted-foreground" />
			</Button>
			<ConditionPicker
				onOpenChange={setOpen}
				onPick={onPick}
				onType={onType}
				open={open}
			/>
		</div>
	);
}

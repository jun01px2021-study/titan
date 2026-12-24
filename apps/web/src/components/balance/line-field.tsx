"use client";

// The box for the new text of a subtitle (#1706), with how much of it still
// fits on the screen.
import {
	textBytes,
	textProblem,
	tidyText,
} from "@hype/contracts/balance/line-text";
import {
	BALANCE_TEXT_BREAKS_MAX,
	BALANCE_TEXT_MAX,
} from "@hype/contracts/balance/lists";
import { Label } from "@hype/ui/components/label";
import { Textarea } from "@hype/ui/components/textarea";
import { useId } from "react";

export function LineField({
	onChange,
	value,
}: {
	onChange: (text: string) => void;
	value: string;
}) {
	const id = useId();
	const problem = textProblem(value);
	return (
		<div className="grid gap-1.5">
			<Label htmlFor={id}>New text</Label>
			<Textarea
				aria-describedby={`${id}-note`}
				aria-invalid={problem ? true : undefined}
				id={id}
				onChange={(event) => onChange(event.target.value)}
				rows={5}
				value={value}
			/>
			<p
				className={
					problem ? "text-destructive text-xs" : "text-muted-foreground text-xs"
				}
				id={`${id}-note`}
			>
				{problem ??
					`${textBytes(tidyText(value))} of ${BALANCE_TEXT_MAX} characters, ${BALANCE_TEXT_BREAKS_MAX + 1} rows at most`}
			</p>
		</div>
	);
}

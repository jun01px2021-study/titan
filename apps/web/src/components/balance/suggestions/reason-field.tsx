"use client";

import { BALANCE_REASON_MAX } from "@hype/contracts/balance/suggestions";
import { Label } from "@hype/ui/components/label";
import { Textarea } from "@hype/ui/components/textarea";

/** Why a change is a good one: what other players read before they vote. */
export function ReasonField({
	onChange,
	value,
}: {
	onChange: (reason: string) => void;
	value: string;
}) {
	return (
		<div className="space-y-1">
			<Label htmlFor="balance-reason">Why should it change?</Label>
			<Textarea
				aria-describedby="balance-reason-note"
				id="balance-reason"
				maxLength={BALANCE_REASON_MAX}
				onChange={(event) => onChange(event.target.value)}
				rows={3}
				value={value}
			/>
			<p
				className="text-muted-foreground text-xs tabular-nums"
				id="balance-reason-note"
			>
				{value.length}/{BALANCE_REASON_MAX}
			</p>
		</div>
	);
}

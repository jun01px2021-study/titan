"use client";

import { Checkbox } from "@hype/ui/components/checkbox";
import { type ReactNode, useId } from "react";

/** Something staff must read and tick before the action goes through. */
export function MustConfirm({
	checked,
	children,
	label,
	onChange,
}: {
	checked: boolean;
	children: ReactNode;
	label: string;
	onChange: (checked: boolean) => void;
}) {
	const id = useId();
	return (
		<div className="space-y-2 rounded-lg bg-tint p-3 text-sm">
			{children}
			<label className="flex items-center gap-2" htmlFor={id}>
				<Checkbox
					checked={checked}
					id={id}
					onCheckedChange={(next) => onChange(next === true)}
				/>
				{label}
			</label>
		</div>
	);
}

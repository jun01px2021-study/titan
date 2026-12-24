"use client";

import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";

/** A short row of options under a name; one is always on. */
export function Choices<T extends string>({
	disabled,
	label,
	onChange,
	options,
	value,
}: {
	disabled?: boolean;
	label: string;
	onChange: (value: T) => void;
	options: readonly { label: string; value: T }[];
	value: T;
}) {
	return (
		<div className="grid gap-1.5">
			<span className="font-medium text-sm">{label}</span>
			<ToggleGroup
				aria-label={label}
				className="flex-wrap"
				disabled={disabled}
				onValueChange={(picked) => {
					const next = options.find((option) => option.value === picked[0]);
					if (next) {
						onChange(next.value);
					}
				}}
				size="sm"
				value={[value]}
				variant="outline"
			>
				{options.map((option) => (
					<ToggleGroupItem key={option.value} value={option.value}>
						{option.label}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
		</div>
	);
}

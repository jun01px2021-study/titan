"use client";

import { type OptionMark, OptionSign } from "@hype/ui/components/option-row";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@hype/ui/components/select";

export interface SelectOption<T extends string> {
	label: string;
	/** Before the label, here and on the button: the dot of a rarity. */
	mark?: OptionMark | undefined;
	value: T;
}

/** Thin wrapper over the Base UI select for flat option lists. */
export function SimpleSelect<T extends string>({
	value,
	onChange,
	options,
	className,
	size = "default",
	id,
	"aria-label": ariaLabel,
}: {
	value: T;
	onChange: (value: T) => void;
	options: readonly SelectOption<T>[];
	className?: string;
	size?: "sm" | "default";
	id?: string;
	"aria-label"?: string;
}) {
	const picked = options.find((option) => option.value === value);
	// Without a dot the button shows the label by itself.
	const face = picked?.mark ? (
		<>
			<OptionSign mark={picked.mark} />
			<span className="truncate">{picked.label}</span>
		</>
	) : null;
	return (
		<Select
			items={options.map((o) => ({ label: o.label, value: o.value }))}
			onValueChange={(v) => {
				if (v !== null) {
					onChange(v as T);
				}
			}}
			value={value}
		>
			<SelectTrigger
				aria-label={ariaLabel}
				className={className}
				id={id}
				size={size}
			>
				<SelectValue>{face}</SelectValue>
			</SelectTrigger>
			<SelectContent>
				{options.map((o) => (
					<SelectItem key={o.value} value={o.value}>
						<OptionSign mark={o.mark} />
						{o.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

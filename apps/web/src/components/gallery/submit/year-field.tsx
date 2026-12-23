"use client";

import { galleryYears } from "@hype/contracts/gallery-submissions";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useId } from "react";

/** The year a post is from: exactly one, picked from the list. */
export function YearField({
	disabled,
	onChange,
	value,
}: {
	disabled?: boolean;
	onChange: (year: number) => void;
	/** Null until one is picked. */
	value: number | null;
}) {
	const id = useId();
	return (
		<Field>
			<FieldLabel htmlFor={id}>Year</FieldLabel>
			<OptionSelect
				disabled={disabled}
				id={id}
				onValueChange={(year) => onChange(Number(year))}
				options={galleryYears().map((year) => ({
					label: String(year),
					value: String(year),
				}))}
				placeholder="Pick the year it was taken"
				value={value === null ? "" : String(value)}
			/>
		</Field>
	);
}

"use client";

import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import type { FormErrors } from "@/hooks/use-form-errors";

const ID = "reg-playerAlertAbove";

/** One server's own number for the player count alert (#409), in Edit server. */
export function PlayerAlertField({
	errors,
	onChange,
	value,
}: {
	errors: FormErrors;
	onChange: (value: string) => void;
	value: string;
}) {
	return (
		<Field>
			<FieldLabel htmlFor={ID}>Player count alert</FieldLabel>
			<Input
				id={ID}
				inputMode="numeric"
				onChange={(e) => {
					errors.clear(ID);
					onChange(e.target.value);
				}}
				value={value}
				{...errors.invalid(ID)}
			/>
			{errors.error(ID)}
			<FieldDescription>
				Staff get one Discord message when more players than this are on the
				server. Leave empty to use the number for all servers. 0 means never.
			</FieldDescription>
		</Field>
	);
}

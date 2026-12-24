"use client";

import type { PoolOption } from "@hype/contracts/staff-map-pools";
import {
	UMC_OPTIONS,
	UMC_VALUE_MAX,
	type UmcOptionType,
	type UmcScope,
	umcOption,
} from "@hype/contracts/umc-options";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import { XIcon } from "lucide-react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import type { FormErrors } from "@/hooks/use-form-errors";

import { ROW_BUTTON } from "./row-place";

/** An option in the form. `id` stays the same while its value is typed. */
export interface OptionRow extends PoolOption {
	id: string;
}

const KEYBOARDS: Record<UmcOptionType, "decimal" | "numeric" | "text"> = {
	decimal: "decimal",
	flags: "text",
	number: "numeric",
	text: "text",
	time: "numeric",
};

/** The options that are not set yet, those the servers read first. */
function choices(scope: UmcScope, rows: readonly OptionRow[]) {
	const taken = new Set(rows.map(({ key }) => key.toLowerCase()));
	const free = UMC_OPTIONS.filter(
		(option) => option.scope === scope && !taken.has(option.key)
	);
	const pick = (unused: boolean) =>
		free
			.filter((option) => option.unused === unused)
			.map(({ help, key, label }) => ({ label, title: help, value: key }));
	return [
		{ label: "Servers use these", options: pick(false) },
		{ label: "Saved, but no server uses them yet", options: pick(true) },
	].filter(({ options }) => options.length > 0);
}

function OptionField({
	form,
	onChange,
	onRemove,
	row,
	scope,
}: {
	form: FormErrors;
	onChange: (value: string) => void;
	onRemove: () => void;
	row: OptionRow;
	scope: UmcScope;
}) {
	const known = umcOption(scope, row.key);
	const label = known?.label ?? row.key;
	return (
		<Field>
			<div className="flex flex-wrap items-center gap-2">
				<FieldLabel className="break-all" htmlFor={row.id}>
					{label}
				</FieldLabel>
				{known?.unused ? <StatusPill>No effect yet</StatusPill> : null}
			</div>
			<div className="flex items-center gap-1">
				<Input
					autoComplete="off"
					id={row.id}
					inputMode={known ? KEYBOARDS[known.type] : "text"}
					maxLength={UMC_VALUE_MAX}
					onChange={(e) => onChange(e.target.value)}
					spellCheck={false}
					value={row.value}
					{...form.invalid(row.id)}
				/>
				<button
					aria-label={`Remove the option ${label}`}
					className={ROW_BUTTON}
					onClick={onRemove}
					type="button"
				>
					<XIcon aria-hidden className="size-4" />
				</button>
			</div>
			<FieldDescription className="text-xs">
				{known?.help ?? "Not an option we know. It is kept as it is."}
			</FieldDescription>
			{form.error(row.id)}
		</Field>
	);
}

/** The options of a category or a map: those that are set, and one to add. */
export function OptionFields({
	form,
	newId,
	onChange,
	rows,
	scope,
}: {
	form: FormErrors;
	/** The id of a row that is added. */
	newId: () => string;
	onChange: (rows: OptionRow[]) => void;
	rows: readonly OptionRow[];
	scope: UmcScope;
}) {
	const free = choices(scope, rows);
	return (
		<fieldset className="space-y-4">
			<legend className="font-medium text-sm">Options</legend>
			{rows.map((row) => (
				<OptionField
					form={form}
					key={row.id}
					onChange={(value) => {
						onChange(rows.map((r) => (r.id === row.id ? { ...r, value } : r)));
						form.clear(row.id);
					}}
					onRemove={() => onChange(rows.filter((r) => r.id !== row.id))}
					row={row}
					scope={scope}
				/>
			))}
			{free.length > 0 ? (
				<OptionSelect
					aria-label="Add an option"
					onValueChange={(key: string) =>
						onChange([...rows, { id: newId(), key, value: "" }])
					}
					options={free}
					placeholder="Add an option"
					value=""
				/>
			) : null}
		</fieldset>
	);
}

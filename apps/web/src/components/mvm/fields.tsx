"use client";

// The small fields the Mission Maker's cards are built from (#919).

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import {
	OptionSelect,
	type PickOptions,
} from "@hype/ui/components/option-select";
import { Switch } from "@hype/ui/components/switch";
import { Textarea } from "@hype/ui/components/textarea";
import {
	ArrowDownIcon,
	ArrowUpIcon,
	CopyIcon,
	PlusIcon,
	Trash2Icon,
	XIcon,
} from "lucide-react";
import { type ReactNode, useId, useState } from "react";

import { ATTRIBUTE_NAMES } from "@/lib/mvm/attribute-names";
import { type KvNode, parseKv, writeKv } from "@/lib/mvm/keyvalues";
import { type AttributeRow, newId } from "@/lib/mvm/mission";

export function TextField({
	hint,
	label,
	numeric,
	onChange,
	placeholder,
	value,
}: {
	hint?: string;
	label: string;
	numeric?: boolean;
	onChange: (value: string) => void;
	placeholder?: string;
	value: string;
}) {
	const id = useId();
	return (
		<div className="grid min-w-0 gap-1.5">
			<Label htmlFor={id}>{label}</Label>
			<Input
				id={id}
				inputMode={numeric ? "decimal" : undefined}
				onChange={(event) => onChange(event.target.value)}
				placeholder={placeholder}
				value={value}
			/>
			{hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
		</div>
	);
}

/** A list typed as words split by commas (spawn points, items). */
export function ListField({
	hint,
	label,
	onChange,
	placeholder,
	value,
}: {
	hint?: string;
	label: string;
	onChange: (value: string[]) => void;
	placeholder?: string;
	value: readonly string[];
}) {
	return (
		<TextField
			hint={hint}
			label={label}
			onChange={(text) =>
				onChange(
					text === "" ? [] : text.split(",").map((part) => part.trimStart())
				)
			}
			placeholder={placeholder}
			value={value.join(", ")}
		/>
	);
}

export function PickField<T extends string>({
	label,
	onChange,
	options,
	value,
}: {
	label: string;
	onChange: (value: T) => void;
	options: PickOptions<T>;
	value: T;
}) {
	const id = useId();
	return (
		<div className="grid min-w-0 gap-1.5">
			<Label htmlFor={id}>{label}</Label>
			<OptionSelect
				id={id}
				onValueChange={onChange}
				options={options}
				value={value}
			/>
		</div>
	);
}

export function ToggleField({
	checked,
	hint,
	label,
	onChange,
}: {
	checked: boolean;
	hint?: ReactNode;
	label: string;
	onChange: (checked: boolean) => void;
}) {
	const id = useId();
	return (
		<div className="flex items-start gap-3">
			<Switch
				checked={checked}
				className="mt-0.5"
				id={id}
				onCheckedChange={(next) => onChange(next)}
			/>
			<div className="grid gap-0.5">
				<Label htmlFor={id}>{label}</Label>
				{hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
			</div>
		</div>
	);
}

/**
 * Keys as KeyValues text, read back when the field loses focus. This is
 * where rafmod's keys and any other key without a field of its own go.
 */
export function KvField({
	hint,
	label,
	nodes,
	onChange,
	rows = 4,
}: {
	hint?: ReactNode;
	label: string;
	nodes: readonly KvNode[];
	onChange: (nodes: KvNode[]) => void;
	rows?: number;
}) {
	const id = useId();
	const written = writeKv(nodes);
	const [draft, setDraft] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const commit = () => {
		if (draft === null) {
			return;
		}
		const parsed = parseKv(draft);
		if (!parsed.ok) {
			setError(parsed.error);
			return;
		}
		setError(null);
		setDraft(null);
		onChange(parsed.file.nodes);
	};
	return (
		<div className="grid min-w-0 gap-1.5">
			<Label htmlFor={id}>{label}</Label>
			<Textarea
				aria-invalid={error ? true : undefined}
				className="font-mono text-xs"
				id={id}
				onBlur={commit}
				onChange={(event) => setDraft(event.target.value)}
				placeholder={'Key "value"\nBlock\n{\n\tKey "value"\n}'}
				rows={rows}
				spellCheck={false}
				value={draft ?? written}
			/>
			{error ? <p className="text-destructive text-xs">{error}</p> : null}
			{!error && hint ? (
				<p className="text-muted-foreground text-xs">{hint}</p>
			) : null}
		</div>
	);
}

/**
 * Attribute name and value pairs, as in CharacterAttributes. The name field
 * suggests the attributes robots are often given, with what a value means.
 */
export function AttributeRows({
	label,
	onChange,
	rows,
}: {
	label: string;
	onChange: (rows: AttributeRow[]) => void;
	rows: readonly AttributeRow[];
}) {
	const names = useId();
	const set = (id: string, patch: Partial<AttributeRow>) =>
		onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
	return (
		<fieldset className="grid min-w-0 gap-2">
			<legend className="mb-1.5 font-medium text-sm">{label}</legend>
			<datalist id={names}>
				{ATTRIBUTE_NAMES.map(([name, means]) => (
					<option key={name} label={means} value={name} />
				))}
			</datalist>
			{rows.map((row) => (
				<div className="flex items-center gap-2" key={row.id}>
					<Input
						aria-label="Attribute name"
						className="min-w-0 flex-[2]"
						list={names}
						onChange={(event) => set(row.id, { name: event.target.value })}
						placeholder="move speed bonus"
						spellCheck={false}
						value={row.name}
					/>
					<Input
						aria-label="Attribute value"
						className="min-w-0 flex-1"
						onChange={(event) => set(row.id, { value: event.target.value })}
						placeholder="0.5"
						value={row.value}
					/>
					<Button
						aria-label="Remove attribute"
						onClick={() => onChange(rows.filter((r) => r.id !== row.id))}
						size="icon-sm"
						variant="ghost"
					>
						<XIcon />
					</Button>
				</div>
			))}
			<Button
				className="justify-self-start"
				onClick={() =>
					onChange([...rows, { id: newId(), name: "", value: "" }])
				}
				size="sm"
				variant="outline"
			>
				<PlusIcon data-icon="inline-start" />
				Add attribute
			</Button>
		</fieldset>
	);
}

/** Move up, move down, duplicate and delete for one item of a list. */
export function ListActions({
	count,
	index,
	label,
	onDuplicate,
	onMove,
	onRemove,
}: {
	count: number;
	index: number;
	label: string;
	onDuplicate: () => void;
	onMove: (to: number) => void;
	onRemove: () => void;
}) {
	return (
		<div className="flex shrink-0 items-center gap-0.5">
			<Button
				aria-label={`Move ${label} up`}
				disabled={index === 0}
				onClick={() => onMove(index - 1)}
				size="icon-sm"
				variant="ghost"
			>
				<ArrowUpIcon />
			</Button>
			<Button
				aria-label={`Move ${label} down`}
				disabled={index === count - 1}
				onClick={() => onMove(index + 1)}
				size="icon-sm"
				variant="ghost"
			>
				<ArrowDownIcon />
			</Button>
			<Button
				aria-label={`Duplicate ${label}`}
				onClick={onDuplicate}
				size="icon-sm"
				variant="ghost"
			>
				<CopyIcon />
			</Button>
			<Button
				aria-label={`Delete ${label}`}
				onClick={onRemove}
				size="icon-sm"
				variant="ghost"
			>
				<Trash2Icon />
			</Button>
		</div>
	);
}

/** A list with one item moved to `to`. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
	const next = [...list];
	const [item] = next.splice(from, 1);
	if (item !== undefined) {
		next.splice(to, 0, item);
	}
	return next;
}

/** A list with `item` put right after index `at`. */
export function insertAfter<T>(list: readonly T[], at: number, item: T): T[] {
	return [...list.slice(0, at + 1), item, ...list.slice(at + 1)];
}

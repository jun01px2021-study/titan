"use client";

// The small fields the Mission Maker's cards are built from (#919, #1303):
// text for names, switches for flags, tiles for a choice, and a fold with the
// KeyValues of everything that has no control of its own.

import { Button } from "@hype/ui/components/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@hype/ui/components/collapsible";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import {
	OptionSelect,
	type PickOptions,
} from "@hype/ui/components/option-select";
import { Switch } from "@hype/ui/components/switch";
import { Textarea } from "@hype/ui/components/textarea";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

import { type KvNode, parseKv, writeKv } from "@/lib/mvm/keyvalues";

/** Finger-sized controls on phones and tablets. */
export const TOUCH_ICON = "max-sm:size-11 pointer-coarse:size-11";
export const TOUCH_ROW = "max-sm:h-11 pointer-coarse:h-11";
const TOUCH_PICK = "w-full max-sm:h-11! pointer-coarse:h-11!";

/** The columns fields stand in. */
export const FIELD_GRID = "grid gap-x-4 gap-y-5 sm:grid-cols-2 xl:grid-cols-3";

export function Hint({ children }: { children: ReactNode }) {
	return <p className="text-muted-foreground text-xs">{children}</p>;
}

export function TextField({
	hint,
	label,
	onChange,
	value,
}: {
	hint?: string;
	label: string;
	onChange: (value: string) => void;
	value: string;
}) {
	const id = useId();
	// A squad's robots are read back from its KeyValues, which drops a space
	// at the end: the box keeps what is typed until it loses focus.
	const [typed, setTyped] = useState<string | null>(null);
	return (
		<div className="grid min-w-0 content-start gap-1.5">
			<Label htmlFor={id}>{label}</Label>
			<Input
				className={TOUCH_ROW}
				id={id}
				onBlur={() => setTyped(null)}
				onChange={(event) => {
					setTyped(event.target.value);
					onChange(event.target.value);
				}}
				value={typed ?? value}
			/>
			{hint ? <Hint>{hint}</Hint> : null}
		</div>
	);
}

export function PickField<T extends string>({
	hint,
	label,
	onChange,
	options,
	value,
}: {
	hint?: string;
	label: string;
	onChange: (value: T) => void;
	options: PickOptions<T>;
	value: T;
}) {
	const id = useId();
	return (
		<div className="grid min-w-0 content-start gap-1.5">
			<Label htmlFor={id}>{label}</Label>
			<OptionSelect
				className={TOUCH_PICK}
				id={id}
				onValueChange={onChange}
				options={options}
				value={value}
			/>
			{hint ? <Hint>{hint}</Hint> : null}
		</div>
	);
}

/** A few choices side by side, one of them on. */
export function ChoiceField<T extends string>({
	hint,
	label,
	onChange,
	options,
	value,
}: {
	hint?: string;
	label: string;
	onChange: (value: T) => void;
	options: readonly { label: string; value: T }[];
	value: T;
}) {
	return (
		<fieldset className="grid min-w-0 content-start gap-1.5">
			<legend className="mb-1.5 font-medium text-sm leading-none">
				{label}
			</legend>
			<div className="flex flex-wrap gap-1">
				{options.map((option) => (
					<Button
						aria-pressed={option.value === value}
						className={TOUCH_ROW}
						key={option.value}
						onClick={() => onChange(option.value)}
						variant={option.value === value ? "default" : "outline"}
					>
						{option.label}
					</Button>
				))}
			</div>
			{hint ? <Hint>{hint}</Hint> : null}
		</fieldset>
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
		<div className="flex pointer-coarse:min-h-11 items-start gap-3 max-sm:min-h-11">
			<Switch
				checked={checked}
				className="mt-0.5"
				id={id}
				onCheckedChange={(next) => onChange(next)}
			/>
			<div className="grid min-w-0 gap-0.5">
				<Label className="leading-6" htmlFor={id}>
					{label}
				</Label>
				{hint ? <Hint>{hint}</Hint> : null}
			</div>
		</div>
	);
}

/** Things most missions leave alone, folded away. */
export function Fold({
	children,
	count = 0,
	title,
}: {
	children: ReactNode;
	/** How many of the things inside are set. */
	count?: number;
	title: string;
}) {
	return (
		<Collapsible className="grid min-w-0 gap-3">
			<CollapsibleTrigger
				render={
					<Button
						className={cn("group/fold justify-self-start", TOUCH_ROW)}
						variant="ghost"
					/>
				}
			>
				<ChevronDownIcon
					className="transition-transform group-data-panel-open/fold:rotate-180"
					data-icon="inline-start"
				/>
				{title}
				{count > 0 ? (
					<span className="rounded-full bg-tint-strong px-1.5 text-xs tabular-nums">
						{count}
					</span>
				) : null}
			</CollapsibleTrigger>
			<CollapsibleContent>
				<div className="grid gap-5 rounded-lg bg-muted/50 p-3">{children}</div>
			</CollapsibleContent>
		</Collapsible>
	);
}

/**
 * Keys as KeyValues text, read back when the field loses focus. This is
 * where rafmod's keys and any other key without a control of its own go.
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
				className="text-xs"
				id={id}
				onBlur={commit}
				onChange={(event) => setDraft(event.target.value)}
				rows={rows}
				spellCheck={false}
				value={draft ?? written}
			/>
			{error ? <p className="text-destructive text-xs">{error}</p> : null}
			{!error && hint ? <Hint>{hint}</Hint> : null}
		</div>
	);
}

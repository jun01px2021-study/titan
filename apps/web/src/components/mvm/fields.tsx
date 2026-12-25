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
import {
	OptionSelect,
	type PickOptions,
} from "@hype/ui/components/option-select";
import { Switch } from "@hype/ui/components/switch";
import { Textarea } from "@hype/ui/components/textarea";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

import {
	type KvFile,
	type KvNode,
	parseKv,
	writeKv,
} from "@/lib/mvm/keyvalues";

import { FieldLabel, type FieldLook } from "./options/field-label";
import { OptionIcon } from "./options/look";
import { OptionButton } from "./options/option-button";
import { useStandardOnly } from "./options/use-option-prefs";
import { TOUCH_PICK, TOUCH_ROW } from "./touch";

/** The columns fields stand in, by the room there is and not the screen. */
export const FIELD_GRID =
	"grid gap-x-4 gap-y-5 @md:grid-cols-2 @3xl:grid-cols-3";

/** The same beside a robot's preview. */
export const ROBOT_GRID = FIELD_GRID;

export function Hint({ children }: { children: ReactNode }) {
	return <p className="text-muted-foreground text-xs">{children}</p>;
}

export function TextField({
	children,
	onChange,
	value,
	...look
}: FieldLook & {
	/** Beside the box: a button that searches for it. */
	children?: ReactNode;
	onChange: (value: string) => void;
	value: string;
}) {
	const id = useId();
	// A squad's robots are read back from its KeyValues, which drops a space
	// at the end: the box keeps what is typed until it loses focus.
	const [typed, setTyped] = useState<string | null>(null);
	return (
		<div className="grid min-w-0 content-start gap-1.5">
			<FieldLabel {...look} htmlFor={id} />
			<div className="flex min-w-0 items-center gap-1.5">
				<Input
					className={cn("min-w-0 flex-1", TOUCH_ROW)}
					id={id}
					onBlur={() => setTyped(null)}
					onChange={(event) => {
						setTyped(event.target.value);
						onChange(event.target.value);
					}}
					value={typed ?? value}
				/>
				{children}
			</div>
		</div>
	);
}

export function PickField<T extends string>({
	onChange,
	options,
	value,
	...look
}: FieldLook & {
	onChange: (value: T) => void;
	options: PickOptions<T>;
	value: T;
}) {
	const id = useId();
	return (
		<div className="grid min-w-0 content-start gap-1.5">
			<FieldLabel {...look} htmlFor={id} />
			<OptionSelect
				className={TOUCH_PICK}
				id={id}
				onValueChange={onChange}
				options={options}
				value={value}
			/>
		</div>
	);
}

export interface ChoiceOption<T extends string> {
	/** The family its icon and colour come from. */
	group?: string;
	icon?: ReactNode;
	label: string;
	rafmod?: boolean;
	tip?: string;
	value: T;
}

/**
 * A few choices side by side, one of them on. Those only Rafmod reads are
 * hidden with the rest of Rafmod's, unless one is what is set.
 */
export function ChoiceField<T extends string>({
	onChange,
	options,
	value,
	...look
}: FieldLook & {
	onChange: (value: T) => void;
	options: readonly ChoiceOption<T>[];
	value: T;
}) {
	const [standardOnly] = useStandardOnly();
	const shown = standardOnly
		? options.filter((option) => !option.rafmod || option.value === value)
		: options;
	return (
		<fieldset className="grid min-w-0 content-start gap-1.5">
			<legend className="mb-1.5">
				<FieldLabel {...look} />
			</legend>
			<div className="flex flex-wrap gap-1.5">
				{shown.map((option) => (
					<OptionButton
						group={option.group}
						icon={option.icon}
						key={option.value}
						label={option.label}
						on={option.value === value}
						onClick={() => onChange(option.value)}
						rafmod={option.rafmod}
						tip={option.tip}
					/>
				))}
			</div>
		</fieldset>
	);
}

export function ToggleField({
	checked,
	onChange,
	...look
}: FieldLook & {
	checked: boolean;
	onChange: (checked: boolean) => void;
}) {
	const id = useId();
	return (
		<div className="flex pointer-coarse:min-h-11 items-center gap-3 max-sm:min-h-11">
			<Switch
				checked={checked}
				id={id}
				onCheckedChange={(next) => onChange(next)}
			/>
			<FieldLabel {...look} htmlFor={id} />
		</div>
	);
}

/** Things most missions leave alone, folded away. */
export function Fold({
	children,
	count = 0,
	group,
	title,
}: {
	children: ReactNode;
	/** How many of the things inside are set. */
	count?: number;
	/** The family its icon and colour come from. */
	group: string;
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
				<OptionIcon group={group} />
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

/** The keys of typed text; comments after the last one stay with it. */
function typedNodes({ nodes, tail }: KvFile): KvNode[] {
	const last = nodes.at(-1);
	if (!last || tail.length === 0) {
		return nodes;
	}
	const isBlock = Array.isArray(last.value);
	const note = isBlock
		? { ...last.note, end: [...(last.note?.end ?? []), ...tail] }
		: { ...last.note, above: [...(last.note?.above ?? []), ...tail] };
	return [...nodes.slice(0, -1), { ...last, note }];
}

/**
 * Keys as KeyValues text, read back when the field loses focus. This is
 * where rafmod's keys and any other key without a control of its own go.
 */
export function KvField({
	nodes,
	onChange,
	rows = 4,
	...look
}: FieldLook & {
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
		onChange(typedNodes(parsed.file));
	};
	return (
		<div className="grid min-w-0 gap-1.5">
			<FieldLabel {...look} htmlFor={id} />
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
		</div>
	);
}

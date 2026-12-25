"use client";

// The controls of keys that hold a small block of lines (#919, #1618): text
// lines, pairs, attributes, and what only stands as typed keys.

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import { cn } from "@hype/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";

import { nodesOf, replaceMatching, textOf } from "@/lib/mvm/key-nodes";
import type { KvNode } from "@/lib/mvm/keyvalues";
import { plainName } from "@/lib/mvm/names/entry";

import { AttributeRows } from "../attribute-rows";
import { KvField, TextField } from "../fields";
import { AttributeItemDialog } from "../item-pick";
import { TOUCH_ICON, TOUCH_ROW } from "../touch";
import { FieldLabel, type FieldLook } from "./field-label";
import type { KeyControlProps } from "./key-look";
import { NameTools, PickButton } from "./name-field";
import { pairKindOf } from "./name-kinds";

/** Finds an item and puts its name on a new line. */
function AddItem({
	label,
	names,
	onAdd,
}: {
	label: string;
	names: readonly string[];
	onAdd: (name: string) => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<PickButton label={label} onClick={() => setOpen(true)} />
			<AttributeItemDialog
				cls={null}
				names={names}
				onOpenChange={setOpen}
				onPick={onAdd}
				open={open}
			/>
		</>
	);
}

export function LinesControl({ info, look, node, onChange }: KeyControlProps) {
	const id = useId();
	const nodes = nodesOf(node);
	const names = nodes.map(textOf);
	const key = nodes[0]?.key ?? info.line ?? "";
	const [draft, setDraft] = useState<string | null>(null);
	const commit = () => {
		if (draft === null) {
			return;
		}
		setDraft(null);
		onChange(
			draft
				.split("\n")
				.filter((line) => line.trim())
				.map((value) => ({ key, value: value.replaceAll('"', "'") }))
		);
	};
	return (
		<div className="grid min-w-0 gap-1.5">
			<FieldLabel {...look} htmlFor={id} />
			<div className="flex min-w-0 items-start gap-1.5">
				<Textarea
					className="min-w-0 flex-1"
					id={id}
					onBlur={commit}
					onChange={(event) => setDraft(event.target.value)}
					placeholder="One on each line"
					rows={3}
					value={draft ?? names.join("\n")}
				/>
				{info.line?.toLowerCase() === "item" ? (
					<AddItem
						label={look.label}
						names={names}
						onAdd={(value) => onChange([...nodes, { key, value }])}
					/>
				) : null}
			</div>
		</div>
	);
}

/** What each half of a pair is, in words. */
const PAIR_WORDS: Readonly<Record<string, readonly [string, string]>> = {
	"particle/particle": ["Effect in the game", "Shown instead"],
	"sound/sound": ["Sound in the game", "Played instead"],
	"weapon/number": ["Weapon", "Times the damage"],
};

function PairPart({
	className,
	label,
	onChange,
	type,
	value,
	word,
}: {
	className?: string;
	label: string;
	onChange: (value: string) => void;
	/** The type the catalog has for this half. */
	type: string;
	value: string;
	word: string;
}) {
	const kind = pairKindOf(type);
	return (
		<div className={cn("flex min-w-0 items-center gap-1.5", className)}>
			<Input
				aria-label={label}
				className={cn("min-w-0 flex-1", TOUCH_ROW)}
				inputMode={type === "number" ? "decimal" : undefined}
				onChange={(event) => onChange(event.target.value)}
				placeholder={word}
				value={value}
			/>
			{kind ? (
				<NameTools
					kind={kind}
					label={label}
					onChange={onChange}
					value={value}
				/>
			) : null}
		</div>
	);
}

export function PairsControl({ info, look, node, onChange }: KeyControlProps) {
	const [name, value] = info.pair ?? ["name", "value"];
	const [nameWord, valueWord] = PAIR_WORDS[`${name}/${value}`] ?? [
		plainName(name),
		plainName(value),
	];
	const pairs = nodesOf(node);
	const set = (at: number, patch: Partial<KvNode>) =>
		onChange(
			pairs.map((pair, other) => (other === at ? { ...pair, ...patch } : pair))
		);
	return (
		<fieldset className="grid min-w-0 @md:gap-1.5 gap-3">
			<legend className="mb-1.5">
				<FieldLabel {...look} />
			</legend>
			{pairs.map((pair, at) => (
				<div
					className="grid @md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5"
					// biome-ignore lint/suspicious/noArrayIndexKey: the pairs have no id, and both parts can be typed over
					key={at}
				>
					<PairPart
						label={`${look.label}, ${nameWord} ${at + 1}`}
						onChange={(key) => set(at, { key })}
						type={name}
						value={pair.key}
						word={nameWord}
					/>
					<PairPart
						className="@max-md:col-start-1 @max-md:row-start-2"
						label={`${look.label}, ${valueWord} ${at + 1}`}
						onChange={(text) => set(at, { value: text })}
						type={value}
						value={textOf(pair)}
						word={valueWord}
					/>
					<Button
						aria-label={`Remove line ${at + 1}`}
						className={TOUCH_ICON}
						onClick={() => onChange(pairs.filter((other) => other !== pair))}
						size="icon-sm"
						variant="ghost"
					>
						<XIcon />
					</Button>
				</div>
			))}
			<Button
				className={cn("justify-self-start", TOUCH_ROW)}
				onClick={() => onChange([...pairs, { key: "", value: "" }])}
				size="sm"
				variant="outline"
			>
				<PlusIcon data-icon="inline-start" />
				Add line
			</Button>
		</fieldset>
	);
}

const isAttribute = (node: KvNode) => typeof node.value === "string";

/** Attributes written straight into the block, and what else it holds. */
export function AttributeNodes({
	look,
	match = isAttribute,
	nodes,
	onChange,
}: {
	look: FieldLook;
	/** Which of the nodes are attributes. */
	match?: (node: KvNode) => boolean;
	nodes: readonly KvNode[];
	onChange: (nodes: KvNode[]) => void;
}) {
	return (
		<AttributeRows
			{...look}
			onChange={(rows) =>
				onChange(
					replaceMatching(
						nodes,
						match,
						rows.map(({ name, value }) => ({ key: name, value }))
					)
				)
			}
			rows={nodes.filter(match).map((node, at) => ({
				id: `${at}-${node.key}`,
				name: node.key,
				value: textOf(node),
			}))}
		/>
	);
}

export function AttributesControl({ look, node, onChange }: KeyControlProps) {
	const nodes = nodesOf(node);
	const isOther = (inner: KvNode) => !isAttribute(inner);
	const others = nodes.filter(isOther);
	return (
		<div className="grid gap-3">
			<AttributeNodes look={look} nodes={nodes} onChange={onChange} />
			{others.length > 0 ? (
				<KvField
					group="files"
					label="Other keys"
					nodes={others}
					onChange={(next) => onChange(replaceMatching(nodes, isOther, next))}
				/>
			) : null}
		</div>
	);
}

export function RawControl({ look, node, onChange }: KeyControlProps) {
	return Array.isArray(node.value) ? (
		<KvField {...look} nodes={node.value} onChange={onChange} />
	) : (
		<TextField {...look} onChange={onChange} value={textOf(node)} />
	);
}

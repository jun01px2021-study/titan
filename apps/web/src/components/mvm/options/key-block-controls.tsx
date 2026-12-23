"use client";

// The controls of keys that hold a small block of lines (#919, #1618): text
// lines, pairs, a map event, attributes, and what only stands as typed keys.

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import { cn } from "@hype/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";

import {
	nodeOf,
	nodesOf,
	replaceMatching,
	textOf,
	withText,
} from "@/lib/mvm/key-nodes";
import type { KvNode } from "@/lib/mvm/keyvalues";

import { AttributeRows } from "../attribute-rows";
import { KvField, TextField } from "../fields";
import { TOUCH_ICON, TOUCH_ROW } from "../touch";
import { FieldLabel, type FieldLook } from "./field-label";
import type { KeyControlProps } from "./key-look";

export function LinesControl({ info, look, node, onChange }: KeyControlProps) {
	const id = useId();
	const written = nodesOf(node).map(textOf).join("\n");
	const [draft, setDraft] = useState<string | null>(null);
	const commit = () => {
		if (draft === null) {
			return;
		}
		setDraft(null);
		const key = nodesOf(node)[0]?.key ?? info.line ?? "";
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
			<Textarea
				id={id}
				onBlur={commit}
				onChange={(event) => setDraft(event.target.value)}
				placeholder="One on each line"
				rows={3}
				value={draft ?? written}
			/>
		</div>
	);
}

export function PairsControl({ info, look, node, onChange }: KeyControlProps) {
	const [name = "name", value = "value"] = info.pair ?? [];
	const pairs = nodesOf(node);
	const set = (at: number, patch: Partial<KvNode>) =>
		onChange(
			pairs.map((pair, other) => (other === at ? { ...pair, ...patch } : pair))
		);
	return (
		<fieldset className="grid min-w-0 gap-1.5">
			<legend className="mb-1.5">
				<FieldLabel {...look} />
			</legend>
			{pairs.map((pair, at) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: the pairs have no id, and both parts can be typed over
				<div className="flex items-center gap-1.5" key={at}>
					<Input
						aria-label={`${look.label}: ${name} ${at + 1}`}
						className={TOUCH_ROW}
						onChange={(event) => set(at, { key: event.target.value })}
						placeholder={name}
						value={pair.key}
					/>
					<Input
						aria-label={`${look.label}: ${value} ${at + 1}`}
						className={TOUCH_ROW}
						onChange={(event) => set(at, { value: event.target.value })}
						placeholder={value}
						value={textOf(pair)}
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

const OUTPUT_PARTS = [
	{
		hint: "The name of the map object that gets the order.",
		key: "Target",
		label: "Map object",
	},
	{ hint: "What it is told to do.", key: "Action", label: "Order" },
	{ hint: "What comes with the order.", key: "Param", label: "Value" },
	{ hint: "Seconds before it is sent.", key: "Delay", label: "Delay" },
] as const;

export function OutputControl({ look, node, onChange }: KeyControlProps) {
	const nodes = nodesOf(node);
	return (
		<fieldset className="grid min-w-0 gap-2">
			<legend className="mb-1.5">
				<FieldLabel {...look} />
			</legend>
			<div className="grid gap-2 sm:grid-cols-2">
				{OUTPUT_PARTS.map(({ hint, key, label }) => (
					<TextField
						hint={hint}
						key={key}
						label={label}
						onChange={(value) => onChange(withText(nodes, key, value))}
						value={textOf(nodeOf(nodes, key))}
					/>
				))}
			</div>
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

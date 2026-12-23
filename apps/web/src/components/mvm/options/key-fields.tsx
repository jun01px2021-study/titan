"use client";

// The settings of a mission block that have no fixed place on its card (#919,
// #1618): the ones that are set, each with its control, and a search over all
// the others. Keys the list does not know stay as typed text, so nothing a
// mission file holds is lost.

import {
	ANY_NAME,
	type KeyInfo,
	type KeyType,
	keyInfo,
} from "@hype/contracts/mvm/catalog/keys";
import { searchIndex } from "@hype/contracts/mvm/catalog/search";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { type ComponentType, useMemo, useState } from "react";

import {
	anyNamed,
	controlOf,
	nodesOf,
	pickableKeys,
	replaceMatching,
	startNode,
} from "@/lib/mvm/key-nodes";
import type { KvNode } from "@/lib/mvm/keyvalues";

import { TypedName } from "../chip-field";
import { KvField } from "../fields";
import { TOUCH_ICON, TOUCH_ROW } from "../touch";
import { FieldLabel } from "./field-label";
import { AttributeNodes } from "./key-block-controls";
import { CONTROLS } from "./key-control";
import { type KeyControlProps, keyLook } from "./key-look";
import { SearchPicker } from "./search-picker";
import { useRecent } from "./use-option-prefs";

const NO_KEYS: ReadonlySet<string> = new Set();

/** Kinds that need the whole width of the card. */
const WIDE: ReadonlySet<KeyType> = new Set([
	"attributes",
	"block",
	"itemAttributes",
	"output",
	"raw",
]);

function BlockControl({ info, look, node, onChange }: KeyControlProps) {
	return (
		<fieldset className="grid min-w-0 gap-2">
			<legend className="mb-2">
				<FieldLabel {...look} />
			</legend>
			<KeyFields
				block={info.block ?? info.type}
				nodes={nodesOf(node)}
				onChange={onChange}
			/>
		</fieldset>
	);
}

/** Every kind of key has a control: a new kind does not compile without. */
export const KEY_CONTROLS: Readonly<
	Record<KeyType, ComponentType<KeyControlProps>>
> = { ...CONTROLS, block: BlockControl, itemAttributes: BlockControl };

/** The name of an entry the maker names, changed when the box is left. */
function EntryName({
	name,
	onChange,
}: {
	name: string;
	onChange: (name: string) => void;
}) {
	const [draft, setDraft] = useState<string | null>(null);
	return (
		<Input
			aria-label="Name"
			className={cn("mb-2 font-medium", TOUCH_ROW)}
			onBlur={() => {
				const next = draft?.trim();
				if (next && next !== name) {
					onChange(next);
				}
				setDraft(null);
			}}
			onChange={(event) => setDraft(event.target.value)}
			spellCheck={false}
			value={draft ?? name}
		/>
	);
}

function KeyCard({
	info,
	node,
	onChange,
	onRemove,
}: {
	info: KeyInfo;
	node: KvNode;
	onChange: (node: KvNode) => void;
	onRemove: () => void;
}) {
	const Control = KEY_CONTROLS[info.type];
	const isNamed = info.key === ANY_NAME;
	return (
		<li
			className={cn(
				"flex min-w-0 items-start gap-2 rounded-lg bg-tint p-2.5",
				WIDE.has(info.type) && "lg:col-span-2"
			)}
			data-key={info.key}
		>
			<div className="min-w-0 flex-1">
				{isNamed ? (
					<EntryName
						name={node.key}
						onChange={(key) => onChange({ ...node, key })}
					/>
				) : null}
				<Control
					info={info}
					look={keyLook(info, node.key)}
					node={node}
					onChange={(value) => onChange({ ...node, value })}
				/>
			</div>
			<Button
				aria-label={`Remove ${isNamed ? node.key : info.label}`}
				className={TOUCH_ICON}
				onClick={onRemove}
				size="icon-sm"
				variant="ghost"
			>
				<XIcon />
			</Button>
		</li>
	);
}

function AddKey({
	block,
	nodes,
	onAdd,
	own,
}: {
	block: string;
	nodes: readonly KvNode[];
	onAdd: (node: KvNode) => void;
	own: ReadonlySet<string>;
}) {
	const [open, setOpen] = useState(false);
	const [recent, addRecent] = useRecent(`keys-${block}`);
	const index = useMemo(
		() =>
			searchIndex(pickableKeys(block, own), ({ key, label, means, words }) => ({
				label,
				means,
				name: key,
				words,
			})),
		[block, own]
	);
	const named = anyNamed(block);
	const pick = (info: KeyInfo) => {
		addRecent(info.key);
		onAdd(startNode(info));
	};
	const set = new Set(nodes.map(({ key }) => key.toLowerCase()));
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			{index.entries.length > 0 ? (
				<Button
					className={TOUCH_ROW}
					onClick={() => setOpen(true)}
					size="sm"
					variant="outline"
				>
					<PlusIcon data-icon="inline-start" />
					Add a setting
				</Button>
			) : null}
			{named && named.type !== "attribute" ? (
				<TypedName
					label={`Add: ${named.label.toLowerCase()}`}
					onAdd={(name) => onAdd(startNode(named, name))}
				/>
			) : null}
			<SearchPicker
				boost={(info) => (recent.includes(info.key) ? 0.25 : 0)}
				description="Search in plain words or by the name in the file."
				footer={
					named ? null : (
						<TypedName
							label="Add by full name"
							onAdd={(name) => {
								setOpen(false);
								const info = keyInfo(block, name);
								onAdd(info ? startNode(info) : { key: name, value: "1" });
							}}
						/>
					)
				}
				index={index}
				onOpenChange={setOpen}
				onPick={pick}
				open={open}
				placeholder="Glow, sound, model…"
				rowOf={(info) => ({
					added: !info.many && set.has(info.key.toLowerCase()),
					group: info.group,
					label: info.label,
					means: info.means,
					name: info.key,
					rafmod: info.rafmod,
				})}
				title="Add a setting"
			/>
		</div>
	);
}

export function KeyFields({
	block,
	nodes,
	onChange,
	own = NO_KEYS,
}: {
	/** The block they stand in, as the key list names it. */
	block: string;
	nodes: readonly KvNode[];
	onChange: (nodes: KvNode[]) => void;
	/** Keys the card has a place for already, in lower case. */
	own?: ReadonlySet<string>;
}) {
	const isAttributes = anyNamed(block)?.type === "attribute";
	const infoOf = (node: KvNode) =>
		own.has(node.key.toLowerCase()) ? null : controlOf(block, node);
	const isAttribute = (node: KvNode) =>
		isAttributes && infoOf(node)?.key === ANY_NAME;
	const isOther = (node: KvNode) => infoOf(node) === null;
	const others = nodes.filter(isOther);
	const cards = nodes.flatMap((node, at) => {
		const info = infoOf(node);
		return info && !isAttribute(node) ? [{ at, info, node }] : [];
	});
	return (
		<div className="grid min-w-0 gap-3">
			{cards.length > 0 ? (
				<ul className="grid grid-flow-row-dense gap-1.5 lg:grid-cols-2">
					{cards.map(({ at, info, node }) => (
						<KeyCard
							info={info}
							key={`${at}-${info.key}`}
							node={node}
							onChange={(next) =>
								onChange(nodes.map((old, other) => (other === at ? next : old)))
							}
							onRemove={() =>
								onChange(nodes.filter((_, other) => other !== at))
							}
						/>
					))}
				</ul>
			) : null}
			<AddKey
				block={block}
				nodes={nodes}
				onAdd={(node) => onChange([...nodes, node])}
				own={own}
			/>
			{isAttributes ? (
				<AttributeNodes
					look={{ group: "attributes", label: "Attributes" }}
					match={isAttribute}
					nodes={nodes}
					onChange={onChange}
				/>
			) : null}
			{others.length > 0 ? (
				<KvField
					hint="Keys the editor has no control for, kept as they are."
					label="Other keys"
					nodes={others}
					onChange={(next) => onChange(replaceMatching(nodes, isOther, next))}
				/>
			) : null}
		</div>
	);
}

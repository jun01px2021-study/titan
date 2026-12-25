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
import { cn } from "@hype/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { type ComponentType, useMemo, useState } from "react";

import {
	anyNamed,
	controlOf,
	meantKey,
	nodeOf,
	nodesOf,
	pickableKeys,
	replaceMatching,
	startNode,
	textOf,
} from "@/lib/mvm/key-nodes";
import type { KvNode } from "@/lib/mvm/keyvalues";
import { insertAfter } from "@/lib/mvm/reorder";
import { freshName } from "@/lib/mvm/template-edit";

import { SearchedName, TypedName } from "../chip-field";
import { KvField } from "../fields";
import { TOUCH_ICON, TOUCH_ROW } from "../touch";
import { FieldLabel } from "./field-label";
import { AttributeNodes } from "./key-block-controls";
import { CONTROLS } from "./key-control";
import { type KeyControlProps, keyLook } from "./key-look";
import { OptionIcon } from "./look";
import { NameBox, NamedRow } from "./named-row";
import { SearchPicker } from "./search-picker";
import { useRecent } from "./use-option-prefs";
import { WikiLink } from "./wiki-link";

const NO_KEYS: ReadonlySet<string> = new Set();
const NO_NAMES: readonly string[] = [];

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

/** What a folded entry says: the name its map object has, or how much is set. */
function entryNote(info: KeyInfo, node: KvNode): string {
	const nodes = nodesOf(node);
	const own = textOf(nodeOf(nodes, "targetname"));
	const count = `${nodes.length} setting${nodes.length === 1 ? "" : "s"}`;
	return `${info.label}, ${own || count}`;
}

/** The list the names of a block's entries are in, when there is one. */
const entryKind = (info: KeyInfo) =>
	info.block === "templateEntity" ? "entityClass" : undefined;

const isEntry = (info: KeyInfo) =>
	info.key === ANY_NAME && info.type === "block";

/** A copy beside it: two map objects can be of one type, no other names repeat. */
const entryCopy = (info: KeyInfo, node: KvNode, nodes: readonly KvNode[]) =>
	entryKind(info)
		? node
		: {
				...node,
				key: freshName(
					nodes.map(({ key }) => key),
					node.key
				),
			};

/** An entry under a name the maker picks, with settings of its own. */
function EntryCard({
	info,
	node,
	onChange,
	onDuplicate,
	onOpenChange,
	onRemove,
	open,
}: {
	info: KeyInfo;
	node: KvNode;
	onChange: (node: KvNode) => void;
	onDuplicate: () => void;
	onOpenChange: (open: boolean) => void;
	onRemove: () => void;
	open: boolean;
}) {
	return (
		<li className="@xl:col-span-2 min-w-0" data-key={info.key}>
			<NamedRow
				icon={<OptionIcon group={info.group} />}
				kind={entryKind(info)}
				name={node.key}
				note={entryNote(info, node)}
				onDuplicate={onDuplicate}
				onOpenChange={onOpenChange}
				onRemove={onRemove}
				onRename={(key) => onChange({ ...node, key })}
				open={open}
			>
				<KeyFields
					block={info.block ?? info.type}
					nodes={nodesOf(node)}
					onChange={(value) => onChange({ ...node, value })}
				/>
			</NamedRow>
		</li>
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
				WIDE.has(info.type) && "@xl:col-span-2"
			)}
			data-key={info.key}
		>
			<div className="min-w-0 flex-1">
				{isNamed ? (
					<div className="mb-2">
						<NameBox
							name={node.key}
							onChange={(key) => onChange({ ...node, key })}
						/>
					</div>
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

/** Adds an entry under a name that is searched for or typed. */
function AddEntry({
	info,
	onAdd,
}: {
	info: KeyInfo;
	onAdd: (node: KvNode) => void;
}) {
	const kind = entryKind(info);
	const label = `Add: ${info.label.toLowerCase()}`;
	const add = (name: string) => onAdd(startNode(info, name));
	return kind ? (
		<SearchedName kind={kind} label={label} onAdd={add} picked={NO_NAMES} />
	) : (
		<TypedName label={label} onAdd={add} />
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
				<AddEntry info={named} onAdd={onAdd} />
			) : null}
			<SearchPicker
				boost={(info) => (recent.includes(info.key) ? 0.25 : 0)}
				description="Search in plain words or by the name in the file."
				footer={
					<div className="flex flex-wrap items-center justify-between gap-2">
						{named ? null : (
							<TypedName
								label="Add by full name"
								onAdd={(name) => {
									setOpen(false);
									const info = keyInfo(block, name);
									onAdd(info ? startNode(info) : { key: name, value: "1" });
								}}
							/>
						)}
						<WikiLink block={block} />
					</div>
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

/** The keys without a control; one with a typo can be put right. */
function OtherKeys({
	block,
	isOther,
	nodes,
	onChange,
	own,
}: {
	block: string;
	isOther: (node: KvNode) => boolean;
	nodes: readonly KvNode[];
	onChange: (nodes: KvNode[]) => void;
	own: ReadonlySet<string>;
}) {
	const typos = nodes.flatMap((node, at) => {
		const key = isOther(node) ? meantKey(block, nodes, node) : null;
		return key && !own.has(key.toLowerCase()) ? [{ at, key, node }] : [];
	});
	return (
		<div className="grid min-w-0 gap-2">
			<KvField
				group="files"
				hint="Keys the editor has no control for, kept as they are."
				label="Other keys"
				nodes={nodes.filter(isOther)}
				onChange={(next) => onChange(replaceMatching(nodes, isOther, next))}
			/>
			{typos.map(({ at, key, node }) => (
				<Button
					className={cn("h-auto justify-self-start text-left", TOUCH_ROW)}
					key={`${at}-${key}`}
					onClick={() =>
						onChange(nodes.map((old, i) => (i === at ? { ...old, key } : old)))
					}
					size="sm"
					variant="outline"
				>
					Change {node.key} to {key}
				</Button>
			))}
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
	const [openAt, setOpenAt] = useState<number | null>(null);
	const isAttributes = anyNamed(block)?.type === "attribute";
	const infoOf = (node: KvNode) =>
		own.has(node.key.toLowerCase()) ? null : controlOf(block, node);
	const isAttribute = (node: KvNode) => {
		const info = infoOf(node);
		return info?.key === ANY_NAME && info.type === "attribute";
	};
	const isOther = (node: KvNode) => infoOf(node) === null;
	const cards = nodes.flatMap((node, at) => {
		const info = infoOf(node);
		return info && !isAttribute(node) ? [{ at, info, node }] : [];
	});
	return (
		<div className="grid min-w-0 gap-3">
			{cards.length > 0 ? (
				<ul className="grid grid-flow-row-dense @xl:grid-cols-2 gap-1.5">
					{cards.map(({ at, info, node }) => {
						const card = {
							info,
							node,
							onChange: (next: KvNode) =>
								onChange(nodes.map((old, i) => (i === at ? next : old))),
							onRemove: () => {
								onChange(nodes.filter((_, i) => i !== at));
								setOpenAt(null);
							},
						};
						const key = `${at}-${info.key}`;
						return isEntry(info) ? (
							<EntryCard
								key={key}
								{...card}
								onDuplicate={() => {
									onChange(
										insertAfter(nodes, at, entryCopy(info, node, nodes))
									);
									setOpenAt(at + 1);
								}}
								onOpenChange={(open) => setOpenAt(open ? at : null)}
								open={openAt === at}
							/>
						) : (
							<KeyCard key={key} {...card} />
						);
					})}
				</ul>
			) : null}
			<AddKey
				block={block}
				nodes={nodes}
				onAdd={(node) => {
					onChange([...nodes, node]);
					setOpenAt(nodes.length);
				}}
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
			{nodes.some(isOther) ? (
				<OtherKeys
					block={block}
					isOther={isOther}
					nodes={nodes}
					onChange={onChange}
					own={own}
				/>
			) : null}
		</div>
	);
}

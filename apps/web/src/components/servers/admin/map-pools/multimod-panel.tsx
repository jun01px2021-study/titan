"use client";

import {
	isMvmMap,
	type MapPoolCatalog,
	poolEntryKey,
} from "@hype/contracts/staff-map-pools";
import { Button } from "@hype/ui/components/button";
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
} from "@hype/ui/components/dropdown-menu";
import { FileTextIcon, FileUpIcon, PlusIcon } from "lucide-react";
import { useRef, useState } from "react";

import { useSearchText } from "@/components/admin/content/use-search-text";
import { SearchField } from "@/components/admin/kit/controls";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import {
	IN_PLACE,
	useUrlFilters,
} from "@/components/admin/kit/use-url-filters";
import { useRowDrag } from "@/hooks/use-row-drag";
import { countLabel } from "@/lib/format";

import { useDialogTarget } from "../staff-list-parts";
import {
	CategoryMaps,
	CategorySection,
	type EntryActions,
	RowMenu,
} from "./category-section";
import { type Ask, MultimodDialog } from "./multimod-dialogs";
import {
	type CategoryRows,
	categoryRows,
	changeCategory,
	changeEntry,
	moveWithin,
	type PoolContent,
} from "./multimod-draft";
import { moveItem, removeMap, switchMissions } from "./pool-draft";
import { MissionsNote } from "./pool-map-flags";
import { DropLine } from "./row-place";
import type { PoolDraftState } from "./use-pool-draft";

/** A short pool needs no search box. */
const SEARCH_FROM = 8;
/** Kept in the address, so a reload and Back keep the search. */
const FILTERS = { q: "" };
/** The section of the maps without a category; no category has this name. */
const LOOSE = "";
const LOOSE_NAME = "Not in a category";

const flipped = (names: ReadonlySet<string>, name: string) => {
	const next = new Set(names);
	if (!next.delete(name)) {
		next.add(name);
	}
	return next;
};

/** Which categories are open. A search opens every one it finds. */
function useOpenCategories(searching: boolean) {
	const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
	const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
	return {
		isOpen: (name: string) => (searching ? !folded.has(name) : open.has(name)),
		/** After a new search: nothing in it is closed yet. */
		reset: () => setFolded(new Set()),
		/** Open one; `before` is its old name. */
		show: (name: string, before: string | null) =>
			setOpen((old) => {
				const next = new Set(old);
				const wasOpen = before === null || next.delete(before);
				return wasOpen ? next.add(name) : next;
			}),
		toggle: (name: string) =>
			searching
				? setFolded((old) => flipped(old, name))
				: setOpen((old) => flipped(old, name)),
	};
}

function CategoryMenu({
	onAsk,
	onSwitch,
	others,
	rows: { category, maps },
}: {
	onAsk: (ask: Ask) => void;
	onSwitch: () => void;
	/** There is another category to put maps in. */
	others: boolean;
	rows: CategoryRows;
}) {
	const put =
		others && maps.length > 0 ? (
			<DropdownMenuItem
				onClick={() =>
					onAsk({
						from: category?.name ?? null,
						kind: "put",
						maps,
						only: null,
					})
				}
			>
				Move or copy maps
			</DropdownMenuItem>
		) : null;
	if (!category) {
		return put ? (
			<RowMenu label="More for maps without a category">{put}</RowMenu>
		) : null;
	}
	const { name } = category;
	return (
		<RowMenu label={`More for ${name}`}>
			<DropdownMenuItem onClick={() => onAsk({ category, kind: "category" })}>
				Name, note and options
			</DropdownMenuItem>
			<DropdownMenuItem onClick={() => onAsk({ group: name, kind: "add" })}>
				Add maps
			</DropdownMenuItem>
			{put}
			<DropdownMenuItem onClick={onSwitch}>
				{category.off ? "Switch on" : "Switch off"}
			</DropdownMenuItem>
			<DropdownMenuSeparator />
			<DropdownMenuItem
				onClick={() => onAsk({ kind: "delete", maps: maps.length, name })}
				variant="destructive"
			>
				Delete
			</DropdownMenuItem>
		</RowMenu>
	);
}

function PanelActions({
	canEdit,
	onAsk,
}: {
	canEdit: boolean;
	onAsk: (ask: Ask) => void;
}) {
	return (
		<>
			<Button onClick={() => onAsk({ kind: "preview" })} variant="outline">
				<FileTextIcon data-icon="inline-start" />
				Preview
			</Button>
			{canEdit ? (
				<>
					<Button onClick={() => onAsk({ kind: "import" })} variant="outline">
						<FileUpIcon data-icon="inline-start" />
						Import
					</Button>
					<Button onClick={() => onAsk({ category: null, kind: "category" })}>
						<PlusIcon data-icon="inline-start" />
						Add category
					</Button>
				</>
			) : null}
		</>
	);
}

/** The categories of a Multi-Mod pool with their maps. Changes wait for Save. */
export function MultimodPanel({
	canEdit,
	catalog,
	edit,
}: {
	canEdit: boolean;
	catalog: MapPoolCatalog;
	edit: PoolDraftState;
}) {
	const { categories, maps } = edit.draft;
	const list = useRef<HTMLUListElement>(null);
	const [filters, setFilters] = useUrlFilters(FILTERS, IN_PLACE);
	const [search, setSearch] = useSearchText(filters.q, (q) =>
		setFilters({ q })
	);
	/** Read out after a change: the list moves in silence otherwise. */
	const [said, setSaid] = useState("");
	const ask = useDialogTarget<Ask>();
	const searchable = maps.length + categories.length >= SEARCH_FROM;
	const query = searchable ? search.trim() : "";
	const sections = useOpenCategories(query !== "");
	const names = categories.map(({ name }) => name);
	const rows = categoryRows(edit.draft, query);
	const loose = rows.find(({ category }) => category === null);

	const change = (next: Partial<PoolContent>, text: string) => {
		edit.setDraft(next);
		setSaid(text);
	};
	const move = (name: string, to: number) => {
		const from = names.indexOf(name);
		if (from >= 0 && to !== from && to >= 0 && to < names.length) {
			change(
				{ categories: moveItem(categories, from, to) },
				`${name}, ${to + 1} of ${names.length}`
			);
		}
	};
	const { drag, start } = useRowDrag(list, names, move);

	const actionsFor = (section: CategoryRows): EntryActions => {
		const from = section.category?.name ?? null;
		return {
			onEdit: (entry) => ask.show({ entry, kind: "entry" }),
			onMove: (entry, keys, to) =>
				change(
					{ maps: moveWithin(maps, keys, poolEntryKey(entry), to) },
					`${entry.map}, ${to + 1} of ${keys.length}`
				),
			onPlace: (entry, keys) => ask.show({ entry, keys, kind: "place-entry" }),
			onPut: names.some((name) => name !== from)
				? (entry) => ask.show({ from, kind: "put", maps: [entry], only: entry })
				: null,
			onRemove: (entry) =>
				change(
					{ maps: removeMap(maps, poolEntryKey(entry)) },
					`${entry.map} removed`
				),
			onSwitch: (entry) =>
				change(
					{
						maps: changeEntry(maps, poolEntryKey(entry), {
							...entry,
							off: !entry.off,
						}),
					},
					`${entry.map} switched ${entry.off ? "on" : "off"}`
				),
			onSwitchMissions: (entry, missions, on) =>
				edit.setDraft({
					maps: switchMissions(maps, poolEntryKey(entry), missions, on),
				}),
		};
	};
	const renderSection = (section: CategoryRows) => {
		const { category } = section;
		const name = category?.name ?? LOOSE;
		const title = category?.name ?? LOOSE_NAME;
		const index = names.indexOf(name);
		return (
			<CategorySection
				canEdit={canEdit}
				key={name}
				menu={
					<CategoryMenu
						onAsk={ask.show}
						onSwitch={() => {
							if (category) {
								const off = !category.off;
								change(
									changeCategory(edit.draft, name, { ...category, off }),
									`${name} switched ${off ? "off" : "on"}`
								);
							}
						}}
						others={names.some((other) => other !== name)}
						rows={section}
					/>
				}
				name={title}
				onToggle={() => sections.toggle(name)}
				open={sections.isOpen(name)}
				rows={section}
				sorting={
					category
						? {
								canDrag: canEdit && query === "" && names.length > 1,
								drag: drag?.id === name ? drag : null,
								onGrab: start(name),
								onPlace: () =>
									ask.show({
										kind: "place-category",
										name,
										place: index + 1,
										total: names.length,
									}),
								onStep: (by) => move(name, index + by),
								place: index + 1,
							}
						: null
				}
			>
				{category ? null : (
					<p className="px-3 pb-2 text-muted-foreground text-sm">
						These maps are not in the vote. Servers get them in their plain
						rotation file, mapcycle.txt.
					</p>
				)}
				<CategoryMaps
					actions={actionsFor(section)}
					canEdit={canEdit}
					catalog={catalog}
					label={category ? `Maps of ${name}` : "Maps without a category"}
					rows={section}
				/>
			</CategorySection>
		);
	};

	return (
		<Panel aria-label="Categories" className="min-w-0 space-y-3">
			<PanelTitle
				actions={<PanelActions canEdit={canEdit} onAsk={ask.show} />}
				hint={
					canEdit
						? "In the order of the vote. Drag a category or a map, or press its number to move it."
						: "In the order of the vote."
				}
				title={`${countLabel(categories.length, "category", "categories")}, ${countLabel(maps.length, "map")}`}
			/>
			{maps.some(({ map }) => isMvmMap(map)) ? <MissionsNote /> : null}
			{searchable ? (
				<SearchField
					label="Find a category or a map"
					onChange={(value) => {
						setSearch(value);
						sections.reset();
					}}
					placeholder="Find a category or a map"
					value={search}
				/>
			) : null}
			{rows.length > 0 ? (
				<div
					className="-mx-2 max-h-[60dvh] overflow-y-auto overscroll-contain md:max-h-[44rem]"
					data-row-scroll=""
				>
					<ul
						aria-label="Categories in the order of the vote"
						className="relative"
						ref={list}
					>
						{rows.filter(({ category }) => category).map(renderSection)}
						{drag && drag.line !== null ? <DropLine top={drag.line} /> : null}
					</ul>
					{loose ? (
						<ul aria-label={LOOSE_NAME}>{renderSection(loose)}</ul>
					) : null}
				</div>
			) : (
				<p className="py-8 text-center text-muted-foreground text-sm">
					{query
						? `Nothing in this pool has "${query}" in its name.`
						: "No categories yet. Add one, or import the umc_mapcycle.txt a server has now."}
				</p>
			)}
			<p className="sr-only" role="status">
				{said}
			</p>
			{ask.target ? (
				<MultimodDialog
					ask={ask.target}
					catalog={catalog}
					edit={edit}
					key={ask.id}
					onChange={change}
					onOpenChange={ask.setOpen}
					onShow={sections.show}
					open={ask.open}
				/>
			) : null}
		</Panel>
	);
}

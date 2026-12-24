"use client";

import { heldMap, heldMapMessage } from "@hype/contracts/held-maps";
import { fullPoolMap } from "@hype/contracts/multimod-pool";
import {
	type MapPoolCatalog,
	type PoolCategory,
	type PoolMap,
	poolEntryKey,
} from "@hype/contracts/staff-map-pools";

import { ConfirmDialog } from "@/components/core/confirm-button";
import { countLabel } from "@/lib/format";

import { AddMapsDialog } from "./add-maps-dialog";
import { ExtrasDialog } from "./extras-dialog";
import { MoveMapDialog } from "./move-map-dialog";
import {
	addToCategory,
	categoryNameProblem,
	changeCategory,
	changeEntry,
	importUmc,
	moveWithin,
	newCategory,
	type PoolContent,
	putInCategory,
	removeCategory,
} from "./multimod-draft";
import { moveItem } from "./pool-draft";
import { PutMapsDialog } from "./put-maps-dialog";
import { UmcImportDialog, UmcPreviewDialog } from "./umc-file-dialogs";
import type { PoolDraftState } from "./use-pool-draft";

/** What a dialog of the editor is about, as it was when it opened. */
export type Ask =
	| { kind: "add"; group: string }
	| { kind: "category"; category: PoolCategory | null }
	| { kind: "delete"; maps: number; name: string }
	| { kind: "entry"; entry: PoolMap }
	| { kind: "import" }
	| { kind: "place-category"; name: string; place: number; total: number }
	| { kind: "place-entry"; entry: PoolMap; keys: string[] }
	| { kind: "preview" }
	| {
			kind: "put";
			/** Null: maps without a category. */
			from: string | null;
			maps: PoolMap[];
			only: PoolMap | null;
	  };

interface DialogProps {
	catalog: MapPoolCatalog;
	edit: PoolDraftState;
	/** Change the draft, and say what changed. */
	onChange: (next: Partial<PoolContent>, said: string) => void;
	onOpenChange: (open: boolean) => void;
	/** A category is new, or has a new name: show it. */
	onShow: (name: string, before: string | null) => void;
	open: boolean;
}

function CategoryDialog({
	category,
	edit,
	onChange,
	onOpenChange,
	onShow,
	open,
}: DialogProps & { category: PoolCategory | null }) {
	const { categories } = edit.draft;
	const before = category?.name ?? null;
	return (
		<ExtrasDialog
			confirmLabel={category ? "Done" : "Add category"}
			description={
				category
					? "Its maps follow a new name."
					: "It goes to the end of the vote. Add its maps next."
			}
			nameProblem={(name) => categoryNameProblem(categories, name, before)}
			onDone={(next) => {
				if (before === null) {
					onChange({ categories: [...categories, next] }, `${next.name} added`);
				} else {
					onChange(
						changeCategory(edit.draft, before, next),
						`${next.name} changed`
					);
				}
				onShow(next.name, before);
			}}
			onOpenChange={onOpenChange}
			open={open}
			scope="category"
			start={category ?? newCategory()}
			title={category ? category.name : "New category"}
		/>
	);
}

function EntryDialog({
	edit,
	entry,
	onChange,
	onOpenChange,
	open,
}: DialogProps & { entry: PoolMap }) {
	const held = heldMap(entry.map);
	return (
		<ExtrasDialog
			description={entry.group ? `In ${entry.group}.` : "Not in a category."}
			locked={held ? `${heldMapMessage(held)}.` : null}
			onDone={({ note, off, options }) =>
				onChange(
					{
						maps: changeEntry(edit.draft.maps, poolEntryKey(entry), {
							...fullPoolMap(entry),
							note,
							off,
							options,
						}),
					},
					`${entry.map} changed`
				)
			}
			onOpenChange={onOpenChange}
			open={open}
			scope="map"
			start={{
				name: entry.map,
				note: entry.note,
				off: entry.off,
				options: entry.options,
			}}
			title={entry.map}
		/>
	);
}

/** The dialog that is open in the Multi-Mod editor. */
export function MultimodDialog({ ask, ...props }: DialogProps & { ask: Ask }) {
	const { catalog, edit, onChange, onOpenChange, onShow, open } = props;
	const { categories, maps } = edit.draft;
	const shared = { onOpenChange, open };
	switch (ask.kind) {
		case "add":
			return (
				<AddMapsDialog
					{...shared}
					catalog={catalog}
					group={ask.group}
					maps={maps}
					onAdd={(entries) => {
						const next = addToCategory(
							maps,
							ask.group,
							entries.map(({ map }) => map)
						);
						onChange(
							{ maps: next },
							`${countLabel(next.length - maps.length, "map")} added to ${ask.group}`
						);
						onShow(ask.group, null);
					}}
				/>
			);
		case "category":
			return <CategoryDialog {...props} category={ask.category} />;
		case "delete":
			return (
				<ConfirmDialog
					{...shared}
					confirmLabel="Delete category"
					description={
						ask.maps > 0
							? `${countLabel(ask.maps, "map")} in it will be deleted too. To keep a map, move or copy it first. Servers get the change after you save.`
							: "Servers get the change after you save."
					}
					destructive
					onConfirm={() =>
						onChange(
							removeCategory(edit.draft, ask.name),
							`${ask.name} deleted`
						)
					}
					title={`Delete ${ask.name}?`}
				/>
			);
		case "entry":
			return <EntryDialog {...props} entry={ask.entry} />;
		case "import":
			return (
				<UmcImportDialog
					{...shared}
					content={edit.draft}
					onImport={(read) =>
						onChange(
							importUmc(edit.draft, read),
							`${countLabel(read.categories.length, "category", "categories")} imported`
						)
					}
				/>
			);
		case "place-category":
			return (
				<MoveMapDialog
					{...shared}
					map={ask.name}
					noun="category"
					onMove={(place) =>
						onChange(
							{
								categories: moveItem(
									categories,
									categories.findIndex(({ name }) => name === ask.name),
									place - 1
								),
							},
							`${ask.name}, ${place} of ${ask.total}`
						)
					}
					place={ask.place}
					total={ask.total}
				/>
			);
		case "place-entry": {
			const key = poolEntryKey(ask.entry);
			return (
				<MoveMapDialog
					{...shared}
					map={ask.entry.map}
					onMove={(place) =>
						onChange(
							{ maps: moveWithin(maps, ask.keys, key, place - 1) },
							`${ask.entry.map}, ${place} of ${ask.keys.length}`
						)
					}
					place={ask.keys.indexOf(key) + 1}
					total={ask.keys.length}
				/>
			);
		}
		case "preview":
			return (
				<UmcPreviewDialog {...shared} content={edit.draft} dirty={edit.dirty} />
			);
		case "put":
			return (
				<PutMapsDialog
					{...shared}
					catalog={catalog}
					from={ask.from}
					maps={ask.maps}
					only={ask.only}
					onPut={(keys, group, how) => {
						const put = putInCategory(maps, keys, group, how);
						const verb = how === "copy" ? "copied" : "moved";
						onChange(
							{ maps: put.maps },
							`${countLabel(put.done, "map")} ${verb} to ${group}`
						);
						onShow(group, null);
					}}
					targets={categories
						.map(({ name }) => name)
						.filter((name) => name !== ask.from)}
				/>
			);
		default:
			return null;
	}
}

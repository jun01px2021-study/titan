"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { formatFlairCredits } from "@hype/contracts/flair-catalog";
import type { WardrobeCatalogItem } from "@hype/contracts/wardrobe";
import {
	priceCents,
	WARDROBE,
	type WardrobeKind,
	type WardrobeLoadout,
} from "@hype/contracts/wardrobe-catalog";
import { Button } from "@hype/ui/components/button";
import { ListReset } from "@hype/ui/components/list-reset";
import { useListMemory } from "@hype/ui/hooks/use-list-memory";
import { defineList, oneOf } from "@hype/ui/lib/list-memory";
import { CircleSlashIcon } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";

import { ListBar, ListLine, NoMatch } from "@/components/items/picker/list-bar";
import { useChunks } from "@/components/items/picker/use-chunks";
import { LookImage } from "@/components/wardrobe/look-image";
import {
	ANY_GROUP,
	classesNote,
	LOOK_SORTS,
	type LookSort,
	lookFacets,
	lookGroupName,
	lookGroups,
	shownLooks,
} from "@/components/wardrobe/look-list";
import { useWardrobeCatalog } from "@/components/wardrobe/use-wardrobe-catalog";
import { countLabel } from "@/lib/format";

import { type LockedNote, wardrobeNote } from "./locked-note";
import { ChoiceTile } from "./look-tiles";

const SEARCH_MAX = 80;
const SORT_LABELS: Record<LookSort, string> = {
	catalog: "TF2 order",
	name: "Name, A to Z",
};
/** What the entries of a kind are called, one and many. */
const NOUNS: Record<WardrobeKind, readonly [string, string]> = {
	avatar: ["animated avatar", "animated avatars"],
	stance: ["stance", "stances"],
	taunt: ["taunt", "taunts"],
	unusual: ["effect", "effects"],
};

/** Each kind remembers its own group and sort. */
const listOf = (kind: WardrobeKind) =>
	defineList(`wardrobe-${kind}`, {
		group: oneOf<string>([ANY_GROUP, ...lookGroups(kind)], ANY_GROUP),
		sort: oneOf<LookSort>(LOOK_SORTS, "catalog"),
	});
const LISTS = {
	avatar: listOf("avatar"),
	stance: listOf("stance"),
	taunt: listOf("taunt"),
	unusual: listOf("unusual"),
};

/** What stands under a tile's name: its price or "Owned", and who can do it. */
const tileNote = (
	mine: boolean,
	kind: WardrobeKind,
	classes: readonly string[] | undefined
) =>
	[
		mine ? "Owned" : formatFlairCredits(priceCents({ kind })),
		classesNote(classes),
	]
		.filter(Boolean)
		.join(" · ");

/**
 * The Wardrobe tiles of one kind: the empty slot, then every effect, taunt or
 * stance TF2 has with the site's own (#1888), the worn and owned ones first. A
 * search, a group and a sort find one among hundreds. An owned one goes on
 * with a press; a locked one says what it costs. Mount one per kind.
 */
export function WardrobeChoices({
	equipped,
	kind,
	onLocked,
	onPick,
	owned,
	pending,
}: {
	equipped: WardrobeLoadout;
	kind: WardrobeKind;
	onLocked: (note: LockedNote) => void;
	onPick: (itemId: string | null) => void;
	owned: ReadonlySet<string>;
	pending: boolean;
}) {
	const catalog = useWardrobeCatalog();
	const memory = useListMemory(LISTS[kind]);
	const { group, sort } = memory.values;
	const [search, setSearch] = useState("");
	const query = useDeferredValue(search);
	const worn = equipped[kind];
	// The site's own stand there at once, while TF2's are read.
	const items = useMemo(() => {
		const all: readonly WardrobeCatalogItem[] = catalog.data?.items ?? WARDROBE;
		return all.filter((item) => item.kind === kind);
	}, [catalog.data, kind]);
	const list = useMemo(
		() => shownLooks(items, { group, owned, query, sort, worn }),
		[group, items, owned, query, sort, worn]
	);
	const { end, more, shown } = useChunks<HTMLDivElement, (typeof list)[number]>(
		list
	);
	const [one, many] = NOUNS[kind];
	const clear = () => {
		setSearch("");
		memory.set({ group: ANY_GROUP });
	};
	const groups = lookFacets(items, kind);
	let status = countLabel(list.length, one, many);
	if (catalog.isPending) {
		status = `Loading every ${one}`;
	} else if (catalog.isError) {
		status = `TF2's own ${many} did not load.`;
	}
	return (
		<div className="flex min-w-0 flex-col gap-2" {...memory.pending}>
			{groups.length > 0 ? (
				<ListBar
					action={<ListReset changed={memory.changed} onReset={memory.reset} />}
					filters={[
						{
							anyLabel: kind === "unusual" ? "All effects" : "All classes",
							display: lookGroupName,
							facets: groups,
							label: kind === "unusual" ? "Made for" : "Class",
							onChange: (value) => memory.set({ group: value || ANY_GROUP }),
							value: group === ANY_GROUP ? "" : group,
						},
					]}
					noun={many}
					onClear={clear}
					search={{
						label: `Search ${many}`,
						onChange: (next) => setSearch(next.slice(0, SEARCH_MAX)),
						placeholder: `Search ${many}`,
						value: search,
					}}
					shown={list.length}
					sort={{
						labels: SORT_LABELS,
						onChange: (next) =>
							memory.set({ sort: next === "name" ? "name" : "catalog" }),
						options: LOOK_SORTS,
						value: sort,
					}}
				/>
			) : null}
			{groups.length > 0 ? (
				<ListLine
					action={
						catalog.isError ? (
							<Button
								onClick={() => catalog.refetch()}
								size="sm"
								variant="outline"
							>
								Try again
							</Button>
						) : null
					}
					status={status}
				/>
			) : null}
			{/* On a phone the drawer scrolls, not a box inside it. */}
			<div className="flex flex-wrap gap-2 pt-1 md:max-h-[46vh] md:overflow-y-auto">
				<ChoiceTile
					disabled={pending}
					name="Empty slot"
					onClick={() => onPick(null)}
					selected={worn === undefined}
				>
					<CircleSlashIcon className="size-6 text-muted-foreground" />
				</ChoiceTile>
				{shown.map((item) => {
					const mine = owned.has(item.id);
					const note = tileNote(mine, kind, item.classes);
					return (
						<ChoiceTile
							disabled={pending}
							key={item.id}
							locked={!mine}
							lockText={mine ? undefined : note}
							name={plainText(item.name)}
							note={mine ? note : undefined}
							onClick={() =>
								mine ? onPick(item.id) : onLocked(wardrobeNote(item))
							}
							selected={worn === item.id}
						>
							<LookImage
								className="p-1"
								cls={group}
								id={item.id}
								image={item.image}
							/>
						</ChoiceTile>
					);
				})}
				{more ? (
					<div aria-hidden="true" className="h-px w-full" ref={end} />
				) : null}
			</div>
			{list.length === 0 && !catalog.isPending ? (
				<NoMatch onClear={clear} title={`No ${one} matches`} />
			) : null}
		</div>
	);
}

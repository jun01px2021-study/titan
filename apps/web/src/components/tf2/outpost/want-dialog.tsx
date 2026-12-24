"use client";

// The Wants side's picker: any TF2 item from the catalog in the site's
// shared item picker (#937), searched on the server (keys and metal are items
// too), then how many of it and in which quality and effect; or offers in the
// trader's own words.

import {
	type CatalogItem,
	MAX_CATALOG_RESULTS,
} from "@hype/contracts/tf2-trading";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { ItemPickerDialog } from "@/components/items/picker/item-picker";
import { Choice } from "@/components/tf2/choice";
import { searchCatalog } from "@/lib/tf2/trading";
import { MAX_ITEM_SEARCH } from "./outpost-address";
import { type CatalogPickerItem, catalogItem } from "./picker-items";
import { type DraftWant, oneOf } from "./post-draft";
import { tradeError } from "./trade-errors";
import { OUTPOST_KEY } from "./use-trades";
import { OffersWant } from "./want-forms";
import { WantOptions } from "./want-options";

const KINDS = [
	{ id: "item", name: "Item" },
	{ id: "offers", name: "Offers" },
] as const;
type Kind = (typeof KINDS)[number]["id"];

const NO_PICKS: readonly string[] = [];

function KindChoices({
	kind,
	onKind,
}: {
	kind: Kind;
	onKind: (kind: Kind) => void;
}) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
		<div aria-label="Kind" className="flex flex-wrap gap-1.5" role="group">
			{KINDS.map((entry) => (
				<Choice
					className="h-9 px-3 font-medium text-sm"
					key={entry.id}
					on={kind === entry.id}
					onClick={() => onKind(entry.id)}
				>
					{entry.name}
				</Choice>
			))}
		</div>
	);
}

/** What the search found, said under the search box. */
function resultNote(search: string, count: number | undefined): string {
	if (count === undefined || count < MAX_CATALOG_RESULTS) {
		return "";
	}
	return search
		? `Showing the best ${MAX_CATALOG_RESULTS} matches. Type more of the name.`
		: `Showing the first ${MAX_CATALOG_RESULTS} items. Type a name to search every TF2 item.`;
}

function ItemWant({
	open,
	onOpenChange,
	onPick,
	onKind,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onPick: (item: CatalogItem) => void;
	onKind: (kind: Kind) => void;
}) {
	const [q, setQ] = useState("");
	const found = useQuery({
		enabled: open,
		queryFn: () =>
			searchCatalog({ limit: MAX_CATALOG_RESULTS, q: q || undefined }),
		queryKey: [...OUTPOST_KEY, "catalog", q],
		staleTime: 5 * 60_000,
	});
	const items = useMemo(
		() => found.data?.map((item) => catalogItem(item, "")),
		[found.data]
	);
	const note = resultNote(q, found.data?.length);
	return (
		<ItemPickerDialog
			description="Search every TF2 item, keys and metal too. Then say how many you want."
			empty={
				<p className="text-muted-foreground text-sm">No item by that name.</p>
			}
			error={found.error}
			items={items}
			loading={found.isPending}
			onOpenChange={onOpenChange}
			onRetry={() => found.refetch()}
			onSearch={(search) => setQ(search.slice(0, MAX_ITEM_SEARCH))}
			onToggle={(item: CatalogPickerItem) => onPick(item.catalog)}
			open={open}
			picked={NO_PICKS}
			title="What you want"
			toolbar={
				<div className="space-y-2">
					<KindChoices kind="item" onKind={onKind} />
					{found.error ? (
						<p className="text-destructive text-sm" role="alert">
							{tradeError(found.error, "Couldn't search the items.")}
						</p>
					) : null}
					{note ? (
						<p className="text-muted-foreground text-xs" role="status">
							{note}
						</p>
					) : null}
				</div>
			}
		/>
	);
}

export function WantDialog({
	onOpenChange,
	onPick,
	open,
}: {
	onOpenChange: (open: boolean) => void;
	/** Adds the want and closes the picker. */
	onPick: (want: DraftWant) => void;
	open: boolean;
}) {
	const [kind, setKind] = useState<Kind>("item");
	const [chosen, setChosen] = useState<CatalogItem | null>(null);
	if (chosen && open) {
		return (
			<WantOptions
				onBack={() => setChosen(null)}
				onClose={() => {
					setChosen(null);
					onOpenChange(false);
				}}
				onSave={(want) => {
					setChosen(null);
					onPick(want);
				}}
				want={oneOf(chosen)}
			/>
		);
	}
	if (kind === "item") {
		return (
			<ItemWant
				onKind={setKind}
				onOpenChange={onOpenChange}
				onPick={setChosen}
				open={open}
			/>
		);
	}
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>What you want</DialogTitle>
				</DialogHeader>
				<KindChoices kind={kind} onKind={setKind} />
				<OffersWant onPick={onPick} />
			</DialogContent>
		</Dialog>
	);
}

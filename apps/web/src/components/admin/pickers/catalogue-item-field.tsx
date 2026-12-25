"use client";

// One catalogue item for a staff form (Titanium and Chemistry Set grants),
// picked in the site's shared item picker (#937). The picker searches the
// catalogue on the server; a tap picks the item and closes it. On a phone
// the picker is a bottom drawer.

import type { ItemDef } from "@hype/contracts/inventory";
import { Button } from "@hype/ui/components/button";
import { Label } from "@hype/ui/components/label";
import { type QueryKey, useQuery } from "@tanstack/react-query";
import { SearchIcon } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";

import {
	ItemPickerDialog,
	type PickerItem,
} from "@/components/items/picker/item-picker";

interface CatalogueItem extends PickerItem {
	def: ItemDef;
}

const NONE: readonly string[] = [];

function toPicker(def: ItemDef): CatalogueItem {
	return {
		def,
		function: def.function,
		id: def.itemId,
		image: def.image,
		itemId: def.itemId,
		name: def.name,
		quality: def.quality,
		type: def.type,
	};
}

export function CatalogueItemField({
	id,
	label,
	title,
	description,
	minLetters,
	queryKey,
	search,
	value,
	onChange,
	summary,
}: {
	id: string;
	label: string;
	/** Title of the picker. */
	title: string;
	description: string;
	/** The server searches from this many letters on. */
	minLetters: number;
	/** Query key of one search; the search text is added at the end. */
	queryKey: QueryKey;
	search: (q: string) => Promise<ItemDef[]>;
	value: ItemDef | null;
	onChange: (item: ItemDef) => void;
	/** What the form will do with the picked item, under the button. */
	summary?: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const [q, setQ] = useState("");
	// A new opening starts with an empty search, like the picker's field.
	useEffect(() => {
		if (!open) {
			setQ("");
		}
	}, [open]);
	const searching = q.length >= minLetters;
	const results = useQuery({
		enabled: searching,
		queryFn: () => search(q),
		queryKey: [...queryKey, q],
		staleTime: 30_000,
	});
	const items = useMemo(() => {
		if (!searching) {
			return value ? [toPicker(value)] : [];
		}
		return results.data?.map(toPicker);
	}, [searching, results.data, value]);
	const picked = useMemo(() => (value ? [value.itemId] : NONE), [value]);
	return (
		<div className="space-y-2">
			<Label htmlFor={id} id={`${id}-label`}>
				{label}
			</Label>
			{/* The label alone would hide the button's own words from its name. */}
			<div>
				<Button
					aria-labelledby={`${id}-label ${id}-words`}
					id={id}
					onClick={() => setOpen(true)}
					type="button"
					variant="secondary"
				>
					<SearchIcon aria-hidden="true" />
					<span id={`${id}-words`}>
						{value ? "Change item" : "Pick an item"}
					</span>
				</Button>
			</div>
			{summary}
			<ItemPickerDialog
				defaultSort="name"
				description={description}
				empty={
					<p className="text-muted-foreground text-sm">
						{searching
							? "No item matches. Try fewer letters."
							: `Type at least ${minLetters} letters to search the catalogue.`}
					</p>
				}
				error={results.error}
				errorTitle="Couldn't search the catalogue"
				footer={value ? "1 item picked" : "No item picked yet"}
				items={items}
				loading={searching && results.isPending}
				onOpenChange={setOpen}
				onRetry={() => results.refetch()}
				onSearch={setQ}
				onToggle={(item) => {
					onChange(item.def);
					setOpen(false);
				}}
				open={open}
				picked={picked}
				title={title}
				toolbar={
					q && !searching ? (
						<p className="text-muted-foreground text-xs" role="status">
							Type at least {minLetters} letters to search the catalogue.
						</p>
					) : null
				}
			/>
		</div>
	);
}

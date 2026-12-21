"use client";

// Robot items from the TF2 item list (#919) in the site's shared item picker
// (#937): searched on the server by name and narrowed to the robot's class
// when it has one. A pick writes the item's name, which is how a .pop file
// names it. Stock weapons are listed but not picked: the item schema calls
// them TF_WEAPON_ names, and every robot carries its class's stock already.

import type { TfClass } from "@hype/contracts/tf2-creations/common";
import {
	type CatalogItem,
	MAX_CATALOG_RESULTS,
} from "@hype/contracts/tf2-trading";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { SearchIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { ItemPickerDialog } from "@/components/items/picker/item-picker";
import type { PickerItem } from "@/components/items/picker/model";
import type { BotClass } from "@/lib/mvm/mission";
import { searchCatalog } from "@/lib/tf2/trading";

import { ListField, TextField } from "./fields";

const CLASS_IDS: Readonly<Record<BotClass, TfClass>> = {
	Demoman: "demoman",
	Engineer: "engineer",
	Heavyweapons: "heavy",
	Medic: "medic",
	Pyro: "pyro",
	Scout: "scout",
	Sniper: "sniper",
	Soldier: "soldier",
	Spy: "spy",
};

/** The server's name search takes up to 60 characters. */
const MAX_SEARCH = 60;
const LAST_STOCK = 30;
const UPGRADEABLE_STOCK = { first: 190, last: 212 };
const SAPPERS: readonly number[] = [735, 736];

/** The stock weapons (and their Upgradeable copies) every class starts with. */
function isStock(defindex: number): boolean {
	return (
		defindex <= LAST_STOCK ||
		(defindex >= UPGRADEABLE_STOCK.first &&
			defindex <= UPGRADEABLE_STOCK.last) ||
		SAPPERS.includes(defindex)
	);
}

interface RobotPickerItem extends PickerItem {
	catalog: CatalogItem;
}

const pickerItem = (catalog: CatalogItem): RobotPickerItem => ({
	blocked: isStock(catalog.defindex)
		? "A stock weapon: every robot of the class carries it already."
		: null,
	catalog,
	id: String(catalog.defindex),
	image: catalog.iconUrl,
	name: catalog.name,
	quality: "",
	type: catalog.kind === "weapon" ? "Weapon" : "Cosmetic",
});

const wearable = (item: CatalogItem) =>
	item.kind === "weapon" || item.kind === "cosmetic";

function resultNote(q: string, count: number | undefined): string | null {
	if (count === undefined || count < MAX_CATALOG_RESULTS) {
		return null;
	}
	return q
		? `Showing the best ${MAX_CATALOG_RESULTS} matches. Type more of the name.`
		: `Showing the first ${MAX_CATALOG_RESULTS} items. Type a name to search them all.`;
}

function RobotItemDialog({
	botClass,
	description,
	names,
	onOpenChange,
	onToggle,
	open,
	title,
}: {
	botClass: BotClass | "";
	description: string;
	/** The item names the robot has: their tiles show as picked. */
	names: readonly string[];
	onOpenChange: (open: boolean) => void;
	onToggle: (name: string) => void;
	open: boolean;
	title: string;
}) {
	const [q, setQ] = useState("");
	const cls = botClass ? CLASS_IDS[botClass] : undefined;
	const found = useQuery({
		enabled: open,
		queryFn: () =>
			searchCatalog({
				class: cls,
				limit: MAX_CATALOG_RESULTS,
				q: q || undefined,
			}),
		queryKey: ["tf2", "missions", "items", cls ?? "all", q],
		staleTime: 5 * 60_000,
	});
	const items = useMemo(
		() => found.data?.filter(wearable).map(pickerItem),
		[found.data]
	);
	const picked = useMemo(
		() =>
			(items ?? [])
				.filter((item) => names.includes(item.name))
				.map((item) => item.id),
		[items, names]
	);
	const note = resultNote(q, found.data?.length);
	return (
		<ItemPickerDialog
			description={description}
			empty={
				<p className="text-muted-foreground text-sm">No item by that name.</p>
			}
			error={found.error}
			errorTitle="Couldn't load the TF2 item list"
			items={items}
			loading={found.isPending}
			onOpenChange={onOpenChange}
			onRetry={() => found.refetch()}
			onSearch={(search) => setQ(search.trim().slice(0, MAX_SEARCH))}
			onToggle={(item) => onToggle(item.name)}
			open={open}
			picked={picked}
			title={title}
			toolbar={
				note ? <p className="text-muted-foreground text-xs">{note}</p> : null
			}
		/>
	);
}

/** The robot's items, typed or picked from the TF2 item list. */
export function ItemsField({
	botClass,
	items,
	onChange,
}: {
	botClass: BotClass | "";
	items: readonly string[];
	onChange: (items: string[]) => void;
}) {
	const [open, setOpen] = useState(false);
	const toggle = (name: string) =>
		onChange(
			items.includes(name)
				? items.filter((item) => item !== name)
				: [...items.filter(Boolean), name]
		);
	return (
		<div className="grid gap-2">
			<ListField
				hint="Item names as the item schema writes them, split by commas"
				label="Items"
				onChange={onChange}
				placeholder="The Black Box, Bonk Helm"
				value={items}
			/>
			<Button
				className="justify-self-start"
				onClick={() => setOpen(true)}
				size="sm"
				variant="outline"
			>
				<SearchIcon data-icon="inline-start" />
				Pick items
			</Button>
			<RobotItemDialog
				botClass={botClass}
				description={
					botClass
						? `${botClass === "Heavyweapons" ? "Heavy" : botClass} items. Tap one to give it to the robot, tap again to take it off.`
						: "Every class's items, as the template sets the class. Tap one to give it to the robot, tap again to take it off."
				}
				names={items}
				onOpenChange={setOpen}
				onToggle={toggle}
				open={open}
				title="Robot items"
			/>
		</div>
	);
}

/** The item a set of item attributes is for, typed or picked. */
export function ItemNameField({
	botClass,
	onChange,
	value,
}: {
	botClass: BotClass | "";
	onChange: (item: string) => void;
	value: string;
}) {
	const [open, setOpen] = useState(false);
	return (
		<div className="flex min-w-0 flex-1 items-end gap-2">
			<div className="min-w-0 flex-1">
				<TextField
					label="Item attributes for"
					onChange={onChange}
					placeholder="TF_WEAPON_ROCKETLAUNCHER"
					value={value}
				/>
			</div>
			<Button
				aria-label="Pick the item"
				onClick={() => setOpen(true)}
				size="icon"
				variant="outline"
			>
				<SearchIcon />
			</Button>
			<RobotItemDialog
				botClass={botClass}
				description="Tap the item these attributes go on. Stock weapons take their TF_WEAPON_ name, typed in the field."
				names={value ? [value] : []}
				onOpenChange={setOpen}
				onToggle={(name) => {
					onChange(name);
					setOpen(false);
				}}
				open={open}
				title="Item attributes for"
			/>
		</div>
	);
}

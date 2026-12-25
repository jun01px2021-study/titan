"use client";

// Robot items from the TF2 item list (#919, #1303) in the site's shared item
// picker (#937): searched on the server by name and narrowed to the robot's
// class when it has one. A pick writes the item's name, which is how a .pop
// file names it. A robot carries its class's stock weapons already, so those
// are picked only to put attributes on them, by their TF_WEAPON_ name.

import type { TfClass } from "@hype/contracts/tf2-creations/common";
import {
	type CatalogItem,
	MAX_CATALOG_RESULTS,
} from "@hype/contracts/tf2-trading";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { ItemPickerDialog } from "@/components/items/picker/item-picker";
import type { PickerItem } from "@/components/items/picker/model";
import { Tf2ItemTile } from "@/components/items/tf2-item-tile";
import { itemKey } from "@/lib/mvm/item-names";
import { stockFirst, stockWeaponName } from "@/lib/mvm/stock-weapons";
import { searchCatalog } from "@/lib/tf2/trading";

import { TypedName } from "./chip-field";
import { FieldLabel } from "./options/field-label";
import { OptionButton } from "./options/option-button";
import { TOUCH_ICON, TOUCH_ROW } from "./touch";
import { useItemLook } from "./use-item-look";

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

type Kind = "all" | "cosmetic" | "weapon";
const KINDS: readonly { group: string; label: string; value: Kind }[] = [
	{ group: "item", label: "All", value: "all" },
	{ group: "weapons", label: "Weapons", value: "weapon" },
	{ group: "look", label: "Hats", value: "cosmetic" },
];

interface RobotPickerItem extends PickerItem {
	/** The name the .pop file gets. */
	written: string;
}

function pickerItem(catalog: CatalogItem, stock: boolean): RobotPickerItem {
	const schema = stock ? stockWeaponName(catalog.defindex) : null;
	return {
		blocked:
			isStock(catalog.defindex) && !schema
				? "A stock weapon: every robot of the class carries it already."
				: null,
		id: String(catalog.defindex),
		image: catalog.iconUrl,
		name: catalog.name,
		quality: "",
		type: catalog.kind === "weapon" ? "Weapon" : "Cosmetic",
		written: schema ?? catalog.name,
	};
}

/** What the item list calls a weapon and is not one: a crafting token. */
const TOKEN = /^(Slot|Class) Token/;

const wearable = (item: CatalogItem) =>
	(item.kind === "weapon" || item.kind === "cosmetic") &&
	!TOKEN.test(item.name);

function resultNote(q: string, count: number | undefined): string | null {
	if (count === undefined || count < MAX_CATALOG_RESULTS) {
		return null;
	}
	return q
		? `Showing the best ${MAX_CATALOG_RESULTS} matches. Type more of the name.`
		: `Showing the first ${MAX_CATALOG_RESULTS} items. Type a name to search them all.`;
}

export function RobotItemDialog({
	cls,
	description,
	names,
	only,
	onOpenChange,
	onToggle,
	open,
	stock = false,
	title,
}: {
	cls: TfClass | null;
	description: string;
	/** The item names picked so far: their tiles show as picked. */
	names: readonly string[];
	/** The one kind it picks from; every kind, with a filter, when left out. */
	only?: Exclude<Kind, "all">;
	onOpenChange: (open: boolean) => void;
	onToggle: (name: string) => void;
	open: boolean;
	/** Whether stock weapons can be picked: it then opens on the weapons, the
	 * stock ones first. */
	stock?: boolean;
	title: string;
}) {
	const [q, setQ] = useState("");
	const [kind, setKind] = useState<Kind>(only ?? (stock ? "weapon" : "all"));
	const found = useQuery({
		enabled: open,
		queryFn: () =>
			searchCatalog({
				class: cls ?? undefined,
				kind: kind === "all" ? undefined : kind,
				limit: MAX_CATALOG_RESULTS,
				q: q || undefined,
			}),
		queryKey: ["tf2", "missions", "items", cls ?? "all", kind, q],
		staleTime: 5 * 60_000,
	});
	const items = useMemo(() => {
		const listed = found.data
			?.filter(wearable)
			.map((item) => pickerItem(item, stock));
		return listed && stock ? stockFirst(listed) : listed;
	}, [found.data, stock]);
	const picked = useMemo(() => {
		const keys = new Set(names.map(itemKey));
		return (items ?? [])
			.filter((item) => keys.has(itemKey(item.written)))
			.map((item) => item.id);
	}, [items, names]);
	const note = resultNote(q, found.data?.length);
	return (
		<ItemPickerDialog
			defaultSort={stock ? "given" : undefined}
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
			onToggle={(item) => onToggle(item.written)}
			open={open}
			picked={picked}
			title={title}
			toolbar={
				only && !note ? null : (
					<div className="grid gap-2">
						{only ? null : (
							<div className="flex flex-wrap gap-1.5">
								{KINDS.map((entry) => (
									<OptionButton
										group={entry.group}
										key={entry.value}
										label={entry.label}
										on={entry.value === kind}
										onClick={() => setKind(entry.value)}
									/>
								))}
							</div>
						)}
						{note ? (
							<p className="text-muted-foreground text-xs">{note}</p>
						) : null}
					</div>
				)
			}
		/>
	);
}

/** One thing the robot has, with its picture and a button that takes it off. */
function WornItem({
	cls,
	name,
	onRemove,
}: {
	cls: TfClass | null;
	name: string;
	onRemove: () => void;
}) {
	const look = useItemLook(name, cls);
	return (
		<li className="flex min-w-0 items-center gap-2 rounded-lg bg-tint p-1">
			<Tf2ItemTile className="size-9 shrink-0 p-0.5" {...look} />
			<span className="min-w-0 truncate font-medium text-sm">{look.name}</span>
			<Button
				aria-label={`Take off ${look.name}`}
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

/** The robot's weapons, picked from the TF2 item list. Its cosmetics are in
 * the same list of a .pop file and stay in it; they have a tab of their own. */
export function ItemsField({
	cls,
	isHat,
	items,
	onChange,
}: {
	cls: TfClass | null;
	isHat: (name: string) => boolean;
	items: readonly string[];
	onChange: (items: string[]) => void;
}) {
	const [open, setOpen] = useState(false);
	const worn = items.filter((item) => item.trim());
	const weapons = [...new Set(worn)].filter((item) => !isHat(item));
	const has = (name: string) =>
		worn.some((item) => itemKey(item) === itemKey(name));
	const remove = (name: string) =>
		onChange(worn.filter((item) => itemKey(item) !== itemKey(name)));
	const toggle = (name: string) =>
		has(name) ? remove(name) : onChange([...worn, name]);
	return (
		<fieldset className="grid min-w-0 gap-2" data-item-picker="">
			<legend className="mb-2">
				<FieldLabel
					group="weapons"
					hint="Hats and miscs are on the Cosmetics tab."
					label="Weapons"
				/>
			</legend>
			{weapons.length > 0 ? (
				<ul className="flex flex-wrap gap-1.5">
					{weapons.map((name) => (
						<WornItem
							cls={cls}
							key={name}
							name={name}
							onRemove={() => remove(name)}
						/>
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">
					Stock weapons, or what its template gives it.
				</p>
			)}
			<div className="flex flex-wrap items-center gap-1">
				<Button
					className={TOUCH_ROW}
					onClick={() => setOpen(true)}
					variant="outline"
				>
					<PlusIcon data-icon="inline-start" />
					Pick weapons
				</Button>
				<TypedName
					label="Add by name"
					onAdd={(name) => {
						if (!has(name)) {
							onChange([...worn, name]);
						}
					}}
				/>
			</div>
			<RobotItemDialog
				cls={cls}
				description="Tap one to give it to the robot, tap again to take it off."
				names={weapons}
				only="weapon"
				onOpenChange={setOpen}
				onToggle={toggle}
				open={open}
				title="Weapons"
			/>
		</fieldset>
	);
}

/** Picks the one item a set of attributes goes on, stock weapons too. */
export function AttributeItemDialog({
	cls,
	names,
	onOpenChange,
	onPick,
	open,
}: {
	cls: TfClass | null;
	names: readonly string[];
	onOpenChange: (open: boolean) => void;
	onPick: (name: string) => void;
	open: boolean;
}) {
	return (
		<RobotItemDialog
			cls={cls}
			description="Tap the weapon or hat to change."
			names={names}
			onOpenChange={onOpenChange}
			onToggle={(name) => {
				onOpenChange(false);
				if (!names.some((other) => itemKey(other) === itemKey(name))) {
					onPick(name);
				}
			}}
			open={open}
			stock
			title="Which item?"
		/>
	);
}

"use client";

// The attributes of the things a robot carries (#1303): pick the weapon or
// hat, then its attributes. A hat with only a paint, effect or style is on the
// Cosmetics tab (#1961).

import type { TfClass } from "@hype/contracts/tf2-creations/common";
import { Button } from "@hype/ui/components/button";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { Tf2ItemTile } from "@/components/items/tf2-item-tile";
import { onlyLooks } from "@/lib/mvm/cosmetics";
import { itemKey } from "@/lib/mvm/item-names";
import { type ItemAttributes, newId } from "@/lib/mvm/mission";

import { AttributeRows } from "./attribute-rows";
import { AttributeItemDialog } from "./item-pick";
import { FieldLabel } from "./options/field-label";
import { WeaponUseProvider, weaponUse } from "./options/robot-use";
import { TOUCH_ICON, TOUCH_ROW } from "./touch";
import { useItemLook, useSlotOf } from "./use-item-look";

function ItemTitle({ cls, name }: { cls: TfClass | null; name: string }) {
	const look = useItemLook(name, cls);
	return (
		<span className="flex min-w-0 flex-1 items-center gap-2">
			<Tf2ItemTile className="size-9 shrink-0 p-0.5" {...look} />
			<span className="truncate font-medium text-sm">{look.name}</span>
		</span>
	);
}

/** Offers something the robot carries, by its picture. */
function ChangeButton({
	cls,
	name,
	onClick,
}: {
	cls: TfClass | null;
	name: string;
	onClick: () => void;
}) {
	const look = useItemLook(name, cls);
	return (
		<Button className="h-11 max-w-full" onClick={onClick} variant="outline">
			<Tf2ItemTile className="size-9 shrink-0 p-0.5" {...look} />
			<span className="truncate">Change {look.name}</span>
		</Button>
	);
}

export function ItemAttributesField({
	cls,
	entries,
	isHat,
	items,
	onChange,
}: {
	cls: TfClass | null;
	entries: readonly ItemAttributes[];
	isHat: (name: string) => boolean;
	/** What the robot carries: offered first. */
	items: readonly string[];
	onChange: (entries: ItemAttributes[]) => void;
}) {
	const [open, setOpen] = useState(false);
	const slotOf = useSlotOf(cls);
	const shown = entries.filter(
		(entry) => !(isHat(entry.item) && onlyLooks(entry))
	);
	const named = new Set(shown.map((entry) => itemKey(entry.item)));
	const offered = [...new Set(items)].filter(
		(item) => item.trim() && !(named.has(itemKey(item)) || isHat(item))
	);
	const add = (item: string) =>
		onChange([...entries, { attributes: [], id: newId(), item }]);
	return (
		<fieldset className="grid min-w-0 gap-2">
			<legend className="mb-2">
				<FieldLabel
					group="damage"
					hint="A weapon or hat with attributes of its own: more damage, a bigger clip, another look."
					label="Changed weapons"
				/>
			</legend>
			{shown.map((entry) => (
				<div className="grid gap-3 rounded-lg bg-tint p-2.5" key={entry.id}>
					<div className="flex items-center gap-2">
						<ItemTitle cls={cls} name={entry.item} />
						<Button
							aria-label={`Remove the attributes of ${entry.item}`}
							className={TOUCH_ICON}
							onClick={() =>
								onChange(entries.filter((other) => other.id !== entry.id))
							}
							size="icon-sm"
							variant="ghost"
						>
							<Trash2Icon />
						</Button>
					</div>
					<WeaponUseProvider value={weaponUse(cls, slotOf(entry.item))}>
						<AttributeRows
							group="attributes"
							label="Attributes"
							onChange={(attributes) =>
								onChange(
									entries.map((other) =>
										other.id === entry.id ? { ...other, attributes } : other
									)
								)
							}
							rows={entry.attributes}
						/>
					</WeaponUseProvider>
				</div>
			))}
			<div className="flex flex-wrap items-center gap-1">
				{offered.map((item) => (
					<ChangeButton
						cls={cls}
						key={item}
						name={item}
						onClick={() => add(item)}
					/>
				))}
				<Button
					className={TOUCH_ROW}
					onClick={() => setOpen(true)}
					size="sm"
					variant="outline"
				>
					<PlusIcon data-icon="inline-start" />
					Change a weapon
				</Button>
			</div>
			<AttributeItemDialog
				cls={cls}
				names={shown.map((entry) => entry.item)}
				onOpenChange={setOpen}
				onPick={add}
				open={open}
			/>
		</fieldset>
	);
}

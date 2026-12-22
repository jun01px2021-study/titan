"use client";

// The attributes of the things a robot carries (#1303): pick the weapon or
// hat, then its attributes.

import type { TfClass } from "@hype/contracts/tf2-creations/common";
import { Button } from "@hype/ui/components/button";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { type ItemAttributes, newId } from "@/lib/mvm/mission";

import { AttributeRows } from "./attribute-rows";
import { TOUCH_ICON, TOUCH_ROW } from "./fields";
import { AttributeItemDialog } from "./item-pick";
import { ItemPicture, itemKey, useItemLook } from "./item-picture";

function ItemTitle({ cls, name }: { cls: TfClass | null; name: string }) {
	const look = useItemLook(name, cls);
	return (
		<span className="flex min-w-0 flex-1 items-center gap-2">
			<ItemPicture cls={cls} name={name} />
			<span className="truncate font-medium text-sm">{look.name}</span>
		</span>
	);
}

export function ItemAttributesField({
	cls,
	entries,
	items,
	onChange,
}: {
	cls: TfClass | null;
	entries: readonly ItemAttributes[];
	/** What the robot carries: offered first. */
	items: readonly string[];
	onChange: (entries: ItemAttributes[]) => void;
}) {
	const [open, setOpen] = useState(false);
	const named = new Set(entries.map((entry) => itemKey(entry.item)));
	const offered = [...new Set(items)].filter(
		(item) => item.trim() && !named.has(itemKey(item))
	);
	const add = (item: string) =>
		onChange([...entries, { attributes: [], id: newId(), item }]);
	return (
		<fieldset className="grid min-w-0 gap-2">
			<legend className="mb-2 font-medium text-sm leading-none">
				Changed weapons
			</legend>
			{entries.map((entry) => (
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
					<AttributeRows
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
				</div>
			))}
			<div className="flex flex-wrap items-center gap-1">
				{offered.map((item) => (
					<Button
						className="h-11 max-w-full"
						key={item}
						onClick={() => add(item)}
						variant="outline"
					>
						<ItemPicture className="bg-transparent" cls={cls} name={item} />
						<span className="truncate">Change {item}</span>
					</Button>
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
				names={entries.map((entry) => entry.item)}
				onOpenChange={setOpen}
				onPick={add}
				open={open}
			/>
		</fieldset>
	);
}

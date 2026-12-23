"use client";

// The first step of an Auto slot (#1772): what may be used up.
import {
	AUTO_SLOT_KEEP_MAX,
	AUTO_SLOT_NEVER,
	AUTO_SLOT_ORDERS,
	type AutoSlotChoices,
} from "@hype/contracts/collection-auto-slot";
import { ITEM_QUALITIES, type ItemQuality } from "@hype/contracts/items";
import { Checkbox } from "@hype/ui/components/checkbox";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import { type ReactNode, useId } from "react";

import { FilterPill } from "@/components/items/picker/facet-select";
import { formatNumber } from "@/lib/format";

import { keepOf, NEVER_WORDS, ORDER_WORDS } from "./auto-slot-model";
import type { CollectionSection } from "./types";

const ORDERS = AUTO_SLOT_ORDERS.map((value) => ({
	label: ORDER_WORDS[value],
	value,
}));

function Part({ children, title }: { children: ReactNode; title: string }) {
	const id = useId();
	return (
		<section aria-labelledby={id} className="space-y-2">
			<h3 className="font-medium text-sm" id={id}>
				{title}
			</h3>
			{children}
		</section>
	);
}

/** Everything, or only the ones that are on. */
function PickSome<T extends string>({
	all,
	onChange,
	options,
	value,
}: {
	all: string;
	onChange: (value: T[] | null) => void;
	options: readonly { count: number; label: string; value: T }[];
	value: readonly T[] | null;
}) {
	const on = options.filter((option) => value?.includes(option.value));
	const toggle = (option: T, add: boolean) => {
		const next = on
			.map((one) => one.value)
			.filter((one) => one !== option)
			.concat(add ? [option] : []);
		onChange(next.length > 0 ? next : null);
	};
	return (
		<div className="flex flex-wrap gap-1.5 text-xs">
			<FilterPill on={on.length === 0} onChange={() => onChange(null)}>
				{all}
			</FilterPill>
			{options.map((option) => (
				<FilterPill
					key={option.value}
					on={on.includes(option)}
					onChange={(add) => toggle(option.value, add)}
				>
					{option.label}{" "}
					<span className="tabular-nums opacity-70">
						{formatNumber(option.count)}
					</span>
				</FilterPill>
			))}
		</div>
	);
}

/** Missing items the player has a copy of. */
const readyOf = ({ items }: CollectionSection) =>
	items.filter((item) => item.available && !item.owned);

/** The sections and rarities with something in the backpack for the book. */
export function readyOptions(sections: readonly CollectionSection[]) {
	const qualities = new Map<string, Set<string>>();
	for (const { itemId, quality } of sections.flatMap(readyOf)) {
		const ids = qualities.get(quality) ?? new Set();
		qualities.set(quality, itemId ? ids.add(itemId) : ids);
	}
	return {
		qualities: ITEM_QUALITIES.flatMap((value) => {
			const count = qualities.get(value)?.size ?? 0;
			return count > 0 ? [{ count, label: value, value }] : [];
		}),
		sections: sections.flatMap((section) => {
			const count = readyOf(section).length;
			return count > 0
				? [{ count, label: section.title, value: section.key }]
				: [];
		}),
	};
}

export function AutoSlotChoicesForm({
	choices,
	onChange,
	options,
}: {
	choices: AutoSlotChoices;
	onChange: (choices: AutoSlotChoices) => void;
	options: ReturnType<typeof readyOptions>;
}) {
	const id = useId();
	const set = (part: Partial<AutoSlotChoices>) =>
		onChange({ ...choices, ...part });
	return (
		<div className="space-y-5">
			<Part title="Sections">
				<PickSome<string>
					all="All sections"
					onChange={(sections) => set({ sections })}
					options={options.sections}
					value={choices.sections}
				/>
			</Part>
			<Part title="Rarity">
				<PickSome<ItemQuality>
					all="All rarities"
					onChange={(qualities) => set({ qualities })}
					options={options.qualities}
					value={choices.qualities}
				/>
			</Part>
			<div className="grid gap-5 sm:grid-cols-2">
				<Part title="How many you own">
					<div className="flex items-center gap-2 text-sm">
						<label htmlFor={`${id}-keep`}>More than</label>
						<Input
							aria-describedby={`${id}-keep-note`}
							className="w-20"
							id={`${id}-keep`}
							inputMode="numeric"
							max={AUTO_SLOT_KEEP_MAX}
							min={0}
							onChange={(event) =>
								set({ moreThan: keepOf(event.target.valueAsNumber) })
							}
							type="number"
							value={choices.moreThan}
						/>
						<span>{choices.moreThan === 1 ? "copy" : "copies"}</span>
					</div>
					<p className="text-muted-foreground text-xs" id={`${id}-keep-note`}>
						{choices.moreThan === 0
							? "Your last copy of an item can be used too."
							: "Your last copy of an item always stays."}
					</p>
				</Part>
				<Part title="Which copy">
					<OptionSelect
						aria-label="Which copy is used"
						className="w-full"
						onValueChange={(order) => set({ order })}
						options={ORDERS}
						value={choices.order}
					/>
				</Part>
			</div>
			<Part title="Never use">
				<div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
					{AUTO_SLOT_NEVER.map((rule) => (
						<div className="flex items-center gap-2 text-sm" key={rule}>
							<Checkbox
								checked={choices.never.includes(rule)}
								id={`${id}-${rule}`}
								onCheckedChange={(on) =>
									set({
										never: AUTO_SLOT_NEVER.filter((one) =>
											one === rule ? on === true : choices.never.includes(one)
										),
									})
								}
							/>
							<label htmlFor={`${id}-${rule}`}>{NEVER_WORDS[rule]}</label>
						</div>
					))}
				</div>
				<p className="text-muted-foreground text-xs">
					Listed, in a trade, gift wrapped and broken copies are never used.
				</p>
			</Part>
		</div>
	);
}

"use client";

// Item styles (#1678), like the styles of a TF2 cosmetic: the owner of a copy
// picks how it looks. Every style is a choice of two, saved on the tap, free
// and undone the same way. The one picker for all places: the item window, the
// medal window and the title of the loadout (./copy-styles.tsx).
import { isPaintableItemType } from "@hype/contracts/item-paint";
import {
	ITEM_STYLE_DEFS,
	type ItemStyle,
	styledName,
} from "@hype/contracts/item-styles";
import { isBackMade } from "@hype/contracts/name-tags";
import { isTitleItemType } from "@hype/contracts/player-titles";
import { Label } from "@hype/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@hype/ui/components/radio-group";
import { useId } from "react";

import type { InventoryRow } from "@/components/inventory/types";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { WornTitle } from "@/components/name-tags/worn-title";
import { useMe } from "@/hooks/use-me";

import { wornTitleOf } from "./style-look";
import { useSaveStyle } from "./use-save-style";

/** The two values of a choice; the first one is the default look. */
const VALUES = ["off", "on"] as const;

/** One style: its two looks as radio buttons under its name. */
function StyleChoice({
	on,
	onPick,
	style,
}: {
	on: boolean;
	onPick: (on: boolean) => void;
	style: ItemStyle;
}) {
	const labelId = useId();
	const def = ITEM_STYLE_DEFS[style];
	return (
		<div>
			<p className="text-muted-foreground text-xs" id={labelId}>
				{def.label}
			</p>
			<RadioGroup
				aria-labelledby={labelId}
				className="flex flex-wrap gap-x-5 gap-y-0"
				onValueChange={(value) => onPick(value === "on")}
				value={on ? "on" : "off"}
			>
				{VALUES.map((value) => (
					<Label
						className="min-h-9 cursor-pointer gap-2.5 font-normal"
						key={value}
					>
						<RadioGroupItem value={value} />
						{def[value]}
					</Label>
				))}
			</RadioGroup>
		</div>
	);
}

/** A title or name tag beside the player's name, on the side it is worn. */
function WornPreview({ item }: { item: InventoryRow }) {
	const { data: me } = useMe();
	const name = <span className="font-semibold">{me?.user.name || "You"}</span>;
	const worn = <WornTitle title={wornTitleOf(item)} />;
	return isTitleItemType(item.type) || isBackMade(item.name) ? (
		<>
			{name}
			{worn}
		</>
	) : (
		<>
			{worn} {name}
		</>
	);
}

/** The copy as others see it, in one line that keeps its height. */
function StylePreview({ item }: { item: InventoryRow }) {
	return (
		<p className="h-6 min-w-0 truncate text-sm leading-6">
			<span className="sr-only">Preview: </span>
			{isPaintableItemType(item.type) ? (
				<WornPreview item={item} />
			) : (
				<span className="font-semibold">
					<ColouredText text={styledName(item.name, item.styles)} />
				</span>
			)}
		</p>
	);
}

/**
 * The styles of one copy, for its owner. Nothing for anyone else, for a copy
 * that offers no style, and for one in gift wrap.
 */
export function StylePicker({
	item,
	owned,
}: {
	item: InventoryRow;
	/** The viewer owns this copy (the inspect view has actions). */
	owned: boolean;
}) {
	const headingId = useId();
	const { mutate } = useSaveStyle(item.id);
	const { styles } = item;
	if (!(owned && styles?.offered.length) || item.wrap) {
		return null;
	}
	return (
		<section
			aria-labelledby={headingId}
			className="grid gap-2 rounded-lg bg-tint p-3"
		>
			<h3 className="font-medium text-sm" id={headingId}>
				Style
			</h3>
			<StylePreview item={item} />
			{styles.offered.map((style) => (
				<StyleChoice
					key={style}
					on={styles.picked.includes(style)}
					onPick={(on) => mutate({ id: item.id, on, style })}
					style={style}
				/>
			))}
		</section>
	);
}

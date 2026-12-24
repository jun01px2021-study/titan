"use client";

// The TF2 quality of a picked item (#1886), a choice every item has: a menu on
// a computer, a drawer on a phone.

import { OptionSelect } from "@hype/ui/components/option-select";
import { useId } from "react";

import {
	type StrangeLook,
	strangeTexts,
} from "@/components/items/preview/tf2-lines";
import { toNextRank } from "@/components/strange/strange-words";

import { LOOK_GRID, LookField } from "./item-look/item-look";
import { ITEM_QUALITIES, withQuality, wornQuality } from "./item-quality";
import type { KitItem } from "./loadout-kit";

/** What a Strange weapon counted so far, and how far the next rank is. */
const countedText = ({ kills, parts }: StrangeLook): string | null =>
	kills === undefined
		? null
		: [`${strangeTexts({ kills, parts }).join(". ")}.`, toNextRank(kills)]
				.filter(Boolean)
				.join(" ");

export function QualityField({
	onChange,
	pick,
	strange,
}: {
	onChange: (next: KitItem) => void;
	pick: KitItem;
	/** What it counts, for a Strange weapon (strangeLook). */
	strange?: StrangeLook;
}) {
	const id = useId();
	const quality = wornQuality(pick);
	return (
		<div className="space-y-1.5">
			<div className={LOOK_GRID}>
				<LookField id={id} label="Quality">
					<OptionSelect
						id={id}
						onValueChange={(next) => onChange(withQuality(pick, next))}
						options={ITEM_QUALITIES}
						value={quality}
					/>
				</LookField>
			</div>
			{strange ? (
				<p className="text-pretty text-muted-foreground text-sm">
					{countedText(strange) ??
						"Counts your kills on other players on Titan's servers. Robots count with the part Robots Destroyed."}
				</p>
			) : null}
		</div>
	);
}

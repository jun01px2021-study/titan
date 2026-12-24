"use client";

// The TF2 quality of a picked item (#1886), a choice every item has: a menu on
// a computer, a drawer on a phone.

import { OptionSelect } from "@hype/ui/components/option-select";
import { useId } from "react";

import { LOOK_GRID, LookField } from "./item-look/item-look";
import { ITEM_QUALITIES, withQuality, wornQuality } from "./item-quality";
import type { KitItem } from "./loadout-kit";

export function QualityField({
	counts = false,
	onChange,
	pick,
}: {
	/** Whether a Strange one counts kills: a weapon in the hands does. */
	counts?: boolean;
	onChange: (next: KitItem) => void;
	pick: KitItem;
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
			{counts && quality === "strange" ? (
				<p className="text-pretty text-muted-foreground text-sm">
					Counts your kills on other players, not on bots or robots.
				</p>
			) : null}
		</div>
	);
}

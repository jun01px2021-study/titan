"use client";

// Which of the eight slots the open taunt is in (#2014). Another number moves
// it there; the taunt that was there takes its place.

import { Choice } from "@/components/tf2/choice";
import type { Kit } from "./loadout-kit";
import { TAUNT_SLOTS, type TauntSlot, tauntPlace } from "./taunt-slots";

export function TauntPlace({
	kit,
	onMove,
	slot,
}: {
	kit: Kit;
	onMove: (to: TauntSlot) => void;
	slot: TauntSlot;
}) {
	return (
		<fieldset aria-label="Move it to slot" className="min-w-0 space-y-1.5">
			<p className="text-muted-foreground text-sm">
				Move it to slot. In game, !taunt {tauntPlace(slot)} plays it now.
			</p>
			<div className="grid grid-cols-8 gap-1 sm:flex sm:gap-1.5">
				{TAUNT_SLOTS.map((id) => (
					<Choice
						aria-label={`Slot ${tauntPlace(id)}${kit[id] && id !== slot ? ", swaps the two" : ""}`}
						className="h-9 min-w-0 px-0 font-medium text-sm tabular-nums sm:w-9"
						key={id}
						on={id === slot}
						onClick={() => {
							if (id !== slot) {
								onMove(id);
							}
						}}
					>
						{tauntPlace(id)}
					</Choice>
				))}
			</div>
		</fieldset>
	);
}

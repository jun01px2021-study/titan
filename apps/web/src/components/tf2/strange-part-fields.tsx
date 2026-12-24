"use client";

// The Strange Parts of a Strange weapon (#1911): what it counts besides kills
// on players, up to three, each its own menu. The next one shows once the one
// before it is filled.

import {
	MAX_STRANGE_PARTS,
	STRANGE_PARTS,
	strangePartsOf,
} from "@hype/contracts/strange-parts";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useId } from "react";

import { LOOK_GRID, LookField } from "./item-look/item-look";
import type { KitItem } from "./loadout-kit";
import { withPart } from "./strange-pick";

const NONE = { label: "No part", value: "0" };

export function StrangePartFields({
	onChange,
	pick,
}: {
	onChange: (next: KitItem) => void;
	pick: KitItem;
}) {
	const id = useId();
	const parts = strangePartsOf(pick.parts);
	const places = Math.min(parts.length + 1, MAX_STRANGE_PARTS);
	return (
		<fieldset className="min-w-0 space-y-2">
			<legend className="font-medium text-sm">Strange Parts</legend>
			<div className={LOOK_GRID}>
				{Array.from({ length: places }, (_, at) => at + 1).map((place) => {
					const picked = parts[place - 1];
					return (
						<LookField
							id={`${id}-${place}`}
							key={place}
							label={`Strange Part ${place}`}
						>
							<OptionSelect
								id={`${id}-${place}`}
								onValueChange={(next) =>
									onChange(withPart(pick, place - 1, Number(next) || undefined))
								}
								options={[
									NONE,
									// A part goes on once: the ones in the other places are out.
									...STRANGE_PARTS.filter(
										({ type }) => type === picked || !parts.includes(type)
									).map(({ name, type }) => ({
										label: name,
										value: String(type),
									})),
								]}
								value={String(picked ?? 0)}
							/>
						</LookField>
					);
				})}
			</div>
		</fieldset>
	);
}

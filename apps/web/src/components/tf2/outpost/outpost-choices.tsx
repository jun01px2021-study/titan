"use client";

// What narrows the Outpost's lists: which kind of items they show, and for
// TF2 trades the quality, the unusual effect and the side the search looks at.

import type { EffectKind } from "@hype/contracts/tf2-items/skin";
import { LISTING_SIDES, type ListingSide } from "@hype/contracts/tf2-trading";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useId } from "react";

import { Choice } from "../choice";
import { EffectSelect } from "./effect-select";
import {
	type GoTo,
	OUTPOST_KINDS,
	type OutpostAddress,
	type OutpostKind,
} from "./outpost-address";
import { QUALITY_OPTIONS, qualityOf } from "./qualities";
import { KIND_NAMES } from "./trade-kind";

const SIDE_NAMES: Readonly<Record<ListingSide, string>> = {
	any: "Any",
	have: "Has",
	want: "Wants",
};
/** Any first, then the two sides, as Outpost's search had them. */
const SIDES = [...LISTING_SIDES].sort(
	(a, b) => Number(b === "any") - Number(a === "any")
);
export const PICK = "h-9 px-3.5 font-medium text-sm";
const KIND_LABELS: Readonly<Record<OutpostKind, string>> = {
	both: "Both",
	...KIND_NAMES,
};

/** Both kinds, titan items or TF2 items: the chips above the lists. */
export function KindChoice({
	kind,
	onKind,
}: {
	kind: OutpostKind;
	onKind: (kind: OutpostKind) => void;
}) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
		<div
			aria-label="Which items"
			className="flex flex-wrap gap-1.5"
			role="group"
		>
			{OUTPOST_KINDS.map((option) => (
				<Choice
					className={PICK}
					key={option}
					on={kind === option}
					onClick={() => onKind(option)}
				>
					{KIND_LABELS[option]}
				</Choice>
			))}
		</div>
	);
}

/** The effects of the items the board can hold. */
const EFFECT_KINDS: readonly EffectKind[] = ["hat", "weapon"];

/** The quality and the unusual effect TF2 trades are searched for. */
export function LookChoice({
	address: { effect, quality },
	goTo,
}: {
	address: Pick<OutpostAddress, "effect" | "quality">;
	goTo: GoTo;
}) {
	const id = useId();
	return (
		<div className="grid min-w-0 flex-1 basis-72 grid-cols-2 gap-2 sm:max-w-sm">
			<OptionSelect
				aria-label="Quality"
				onValueChange={(next) => {
					const picked = qualityOf(next);
					goTo(
						// Only an Unusual has an effect.
						picked && picked !== "unusual"
							? { effect: null, quality: picked }
							: { quality: picked },
						"replace"
					);
				}}
				options={QUALITY_OPTIONS}
				value={quality}
			/>
			<div className="min-w-0">
				<Label className="sr-only" htmlFor={id}>
					Unusual effect
				</Label>
				<EffectSelect
					id={id}
					kinds={EFFECT_KINDS}
					onPick={(picked) =>
						goTo(
							picked && quality && quality !== "unusual"
								? { effect: picked.id, quality: "unusual" }
								: { effect: picked?.id ?? null },
							"replace"
						)
					}
					value={effect}
				/>
			</div>
		</div>
	);
}

/** Which side of a TF2 trade the search looks at. */
export function SideChoice({ goTo, side }: { goTo: GoTo; side: ListingSide }) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
		<div aria-label="Search in" className="flex gap-1.5" role="group">
			{SIDES.map((option) => (
				<Choice
					className={PICK}
					key={option}
					on={side === option}
					onClick={() => goTo({ side: option }, "replace")}
				>
					{SIDE_NAMES[option]}
				</Choice>
			))}
		</div>
	);
}

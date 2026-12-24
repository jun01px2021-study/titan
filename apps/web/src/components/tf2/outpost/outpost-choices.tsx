"use client";

// What narrows the Outpost's lists: which kind of items they show, and for
// TF2 trades the side the search looks at. Their quality, skin, wear and
// effect are in ./look-choice.

import { LISTING_SIDES, type ListingSide } from "@hype/contracts/tf2-trading";

import { Choice } from "@/components/tf2/choice";
import { type GoTo, OUTPOST_KINDS, type OutpostKind } from "./outpost-address";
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

// What an Unusual copy (#1449) looks like besides its frame (#1724): the
// effect playing behind the picture, the effect's name large enough to notice,
// and how many of your copies of an item are Unusual. The purple border is
// `itemFrame`'s (item-image.tsx), the small mark on a tile is unusual-mark.tsx.
import type { UnusualCopies } from "@hype/contracts/item-places";
import {
	type UnusualEffectView,
	unusualLine,
} from "@hype/contracts/unusual-effects";
import { SparklesIcon } from "lucide-react";

import { formatNumber } from "@/lib/format";

import { UnusualBackdrop } from "./preview/unusual-backdrop";

/**
 * The effect behind the picture in an Unusual frame, nothing for a plain
 * copy. First child of the frame. It plays only while it is on screen and
 * stands still in low performance mode, and is for large pictures: a row's
 * small tile has the border alone.
 */
export function UnusualBehind({
	unusual,
}: {
	unusual: UnusualEffectView | null | undefined;
}) {
	return unusual ? (
		<UnusualBackdrop
			className="-z-10 rounded-[inherit] bg-[radial-gradient(circle,rgb(32_18_46/0.9),rgb(32_18_46/0.35)_60%,transparent_85%)] filter-none"
			effectId={unusual.id}
		/>
	) : null;
}

/** "Unusual Effect: Burning Flames", above the other facts of a copy. */
export function UnusualEffectLine({
	unusual,
}: {
	unusual: UnusualEffectView | null | undefined;
}) {
	return unusual ? (
		<p className="flex items-center gap-1.5 font-semibold text-[#8650AC] text-base dark:text-[#C9A7E0]">
			<SparklesIcon aria-hidden className="size-4 shrink-0" />
			{unusualLine(unusual)}
		</p>
	) : null;
}

/**
 * For an item in general: "2 of your 5 copies are Unusual: Burning Flames x2".
 * Null when none of them is.
 */
export function unusualCopiesText(
	owned: number,
	copies: readonly UnusualCopies[] | undefined
): string | null {
	if (!copies || copies.length === 0) {
		return null;
	}
	const count = copies.reduce((sum, copy) => sum + copy.count, 0);
	const effects = copies
		.map((copy) =>
			copy.count > 1
				? `${copy.effect.name} x${formatNumber(copy.count)}`
				: copy.effect.name
		)
		.join(", ");
	return owned > 1
		? `${formatNumber(count)} of your ${formatNumber(owned)} copies ${count === 1 ? "is" : "are"} Unusual: ${effects}`
		: `Your copy is Unusual: ${effects}`;
}

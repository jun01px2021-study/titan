// How many of an item a player has and has ever had (#1666), in the words the
// collection book and the item window share. The server counts
// (apps/server services/inventory/ownership-counts.ts).
import type { ItemOwnership } from "@hype/contracts/inventory";

import { formatNumber } from "@/lib/format";

/** "3 now", "12 total" and, for weapons that broke, "2 broke". */
export const ownershipParts = ({
	broken,
	now,
	total,
}: ItemOwnership): string[] => [
	`${formatNumber(now)} now`,
	`${formatNumber(total)} total`,
	...(broken > 0 ? [`${formatNumber(broken)} broke`] : []),
];

/** One line for the preview card and the screen reader. */
export const ownershipText = ({ broken, now, total }: ItemOwnership): string =>
	[
		`Owned ${formatNumber(total)} in total`,
		`${formatNumber(now)} now`,
		...(broken > 0 ? [`${formatNumber(broken)} broke`] : []),
	].join(" · ");

/** The line in the item window; nothing when there is nothing to count. */
export function OwnershipLine({
	ownership,
}: {
	ownership: ItemOwnership | null | undefined;
}) {
	return ownership && ownership.total > 0 ? (
		<p className="text-sm tabular-nums">{ownershipText(ownership)}</p>
	) : null;
}

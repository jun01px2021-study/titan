// The picked TF2 items of a withdrawal as small tiles, equal copies together:
// on the player's order and in their order list (#524).

import type { ExchangeOrderItem } from "@hype/contracts/item-withdrawals";
import { cn } from "@hype/ui/lib/utils";

import { Tf2ItemTile } from "@/components/items/tf2-item-tile";
import { qualityColor } from "@/components/tf2/outpost/qualities";
import { KindMark } from "@/components/tf2/outpost/trade-kind";

import { groupItems } from "./model";

export function ItemStrip({
	className,
	items,
}: {
	className?: string;
	items: readonly ExchangeOrderItem[];
}) {
	return (
		<ul className={cn("flex flex-wrap gap-1.5", className)}>
			{groupItems(items).map(({ count, iconUrl, key, name, quality }) => (
				<li
					className="w-11"
					key={key}
					title={count > 1 ? `${name} (${count}x)` : name}
				>
					<Tf2ItemTile
						badge={<KindMark kind="tf2" />}
						quantity={count}
						src={iconUrl}
						tone={qualityColor(quality)}
					/>
					<span className="sr-only">
						{name}, {count}
					</span>
				</li>
			))}
		</ul>
	);
}

/** Staff's list: "2x Mann Co. Supply Crate Key", a line each. */
export function ItemNames({ items }: { items: readonly ExchangeOrderItem[] }) {
	if (items.length === 0) {
		return null;
	}
	return (
		<ul className="max-w-60 whitespace-normal font-sans text-xs">
			{groupItems(items).map(({ count, key, name }) => (
				<li key={key}>
					{count}x {name}
				</li>
			))}
		</ul>
	);
}

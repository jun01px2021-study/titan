import { qualityColor } from "@hype/contracts/items";
import { PlainTile } from "@hype/site/components/items/plain-tile";
import { cn } from "cn";

import type { LiveRewardItem } from "../lib/live-events";

/**
 * The community goal's reward on Home's goal card (#1113), the site's look
 * (apps/web/src/components/servers/play/live-reward.tsx): the item's catalog
 * art in the launcher's one item tile (#1621), its name and rarity, with the
 * item's text on hover. Without the item, or its picture, the name stands
 * alone: no placeholder art.
 */
export function LiveReward({
	className,
	item,
	name,
}: {
	className?: string;
	item: LiveRewardItem | null | undefined;
	/** The reward's name from the feed, when there is no item. */
	name: string;
}) {
	const color = item ? qualityColor(item.quality) : null;
	const hover = item
		? [item.name, item.quality, item.description].filter(Boolean).join("\n")
		: undefined;
	return (
		<div className={cn("flex items-center gap-2.5", className)} title={hover}>
			{item?.image ? (
				<span className="w-11 shrink-0">
					<PlainTile
						item={{
							fn: "",
							href: "",
							id: "",
							image: item.image,
							name: item.name,
							quality: item.quality ?? "",
							type: "",
						}}
						size={44}
					/>
				</span>
			) : null}
			<div className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
				<span className="truncate font-semibold text-sm">
					{item?.name ?? name}
				</span>
				<span className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
					{item?.quality && color ? (
						<span className="inline-flex shrink-0 items-center gap-1.5">
							<span
								aria-hidden="true"
								className="inline-block size-2 rounded-full"
								style={{ backgroundColor: color }}
							/>
							{item.quality}
						</span>
					) : null}
					<span className="truncate">for everyone who helps</span>
				</span>
			</div>
		</div>
	);
}

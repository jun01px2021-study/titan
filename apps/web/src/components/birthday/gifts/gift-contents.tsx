import type {
	BirthdayGiftContents,
	BirthdayGiftItem,
} from "@hype/contracts/birthday-gifts";
import { cn } from "@hype/ui/lib/utils";

import { ItemTile } from "@/components/items/item-tile";

/** One copy in its quality frame. */
export function GiftItemTile({
	item,
	size = 64,
	className,
}: {
	item: BirthdayGiftItem;
	size?: number;
	className?: string;
}) {
	return (
		<ItemTile className={cn("rounded-xl", className)} item={item} size={size} />
	);
}

/**
 * A copy with its name under it, so a gift says what it holds even where the
 * art is missing (review step, present cards, the unwrap's grid). Two lines
 * at most; the full name is the tooltip.
 */
export function GiftItemWithName({
	item,
	size = 56,
	className,
}: {
	item: BirthdayGiftItem;
	size?: number;
	className?: string;
}) {
	return (
		<span
			className={cn("flex flex-col items-center gap-1", className)}
			style={{ width: size + 16 }}
			title={item.name}
		>
			<GiftItemTile item={item} size={size} />
			<span className="line-clamp-2 w-full break-words text-center text-[11px] leading-tight">
				{item.name}
			</span>
		</span>
	);
}

/** What is in a gift, small: a row of named item tiles. */
export function GiftContentsLine({
	contents,
	className,
}: {
	contents: BirthdayGiftContents;
	className?: string;
}) {
	return (
		<ul
			aria-label={`${contents.items.length} ${contents.items.length === 1 ? "item" : "items"}`}
			className={cn("flex flex-wrap gap-1.5", className)}
		>
			{contents.items.map((item) => (
				<li key={item.id}>
					<GiftItemWithName item={item} size={40} />
				</li>
			))}
		</ul>
	);
}

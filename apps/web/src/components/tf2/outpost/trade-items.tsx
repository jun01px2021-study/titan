// The two sides of a trade as TF2 Outpost drew them: a row of item pictures.
// A wanted item says how many of it, wanted offers are a plate of the trader's
// own words.

import type { DescribedItem, Want } from "@hype/contracts/tf2-trading";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import { qualityColor, specNotes } from "./qualities";
import { TradeTile } from "./trade-tile";

/** The side of one item tile; plates beside it take the same height. */
export const TILE = "w-14 shrink-0 sm:w-16";
const PLATE =
	"flex h-14 shrink-0 flex-col items-center justify-center rounded-[min(16%,15px)] bg-muted px-3 text-center leading-none sm:h-16";

/** "3x Refined Metal"; one of an item is just its name. */
export function countedName(name: string, quantity: number): string {
	return quantity > 1 ? `${quantity}x ${name}` : name;
}

/** One item of a trade: its picture in its quality colour, named on hover. */
export function TradeItem({
	className,
	item,
	onChange,
	quantity = 1,
}: {
	className?: string;
	item: DescribedItem;
	/** Opens what can be changed about it; the tile is then a real button. */
	onChange?: () => void;
	quantity?: number;
}) {
	const tone = qualityColor(item.spec.quality);
	const notes = specNotes(item.spec);
	const name = countedName(item.name, quantity);
	const label = [name, ...notes].join(", ");
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					// A button so the keyboard reaches the item's name: it is
					// only written in the tooltip.
					<button
						aria-label={onChange ? `Change ${label}` : label}
						className={cn(
							TILE,
							"rounded-[min(16%,15px)] outline-none focus-visible:ring-3 focus-visible:ring-ring",
							onChange ? "cursor-pointer" : "cursor-default",
							className
						)}
						onClick={onChange}
						type="button"
					/>
				}
			>
				<TradeTile
					paint={item.spec.paint}
					quantity={quantity}
					src={item.iconUrl}
					tone={tone}
				/>
			</TooltipTrigger>
			<TooltipContent className="max-w-64">
				<p className="font-semibold" style={{ color: tone }}>
					{name}
				</p>
				{notes.length > 0 ? (
					<p className="text-xs opacity-80">{notes.join(" · ")}</p>
				) : null}
			</TooltipContent>
		</Tooltip>
	);
}

/** What else they take, in their own words: "any craft hat". */
export function OffersPlate({ text }: { text: string }) {
	return (
		<span
			className={cn(
				PLATE,
				"max-w-56 items-start text-left font-medium text-sm leading-snug"
			)}
		>
			<span className="line-clamp-2 break-words">{text}</span>
		</span>
	);
}

export function WantTile({ want }: { want: Want }) {
	if (want.kind === "item") {
		return <TradeItem item={want.item} quantity={want.quantity} />;
	}
	return <OffersPlate text={want.text} />;
}

/** One side of a trade, named for screen readers; it wraps when it is long. */
export function TradeSide({
	children,
	name,
}: {
	children: ReactNode;
	name: string;
}) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
		<div
			aria-label={name}
			className="flex min-w-0 flex-wrap items-center gap-1.5"
			role="group"
		>
			{children}
		</div>
	);
}

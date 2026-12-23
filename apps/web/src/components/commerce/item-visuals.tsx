import { Badge } from "@hype/ui/components/badge";
import { cn } from "@hype/ui/lib/utils";

import { ItemImg, itemFrame } from "@/components/items/item-image";
import type { ShownItem } from "@/components/items/preview/preview-data";

import { STATUS_LABEL } from "./format";
import type { OrderStatus } from "./types";

/** Rarity dot + name (shared across packages). */
export { QualityTag } from "@/components/items/item-image";

/** A grid tile's art: under half the phone screen, about 200px from sm up. */
const TILE_SIZES = "(min-width: 640px) 208px, 45vw";

/**
 * A store item's picture in titan's item frame (the quality fade and rule,
 * #771). `framed={false}` inside a tile that is framed itself (ItemCard).
 */
export function ItemImage({
	image,
	name,
	className,
	color,
	framed = true,
	priority,
	quality,
	type,
	effect,
	preview,
	sizes = TILE_SIZES,
}: {
	image: string;
	name: string;
	/** How wide the art is drawn (<img> `sizes`): a grid tile by default. */
	sizes?: string;
	quality?: string;
	/** Item type and its `effect` function: text items draw their own text. */
	type?: string;
	effect?: string | null;
	className?: string;
	/** The colours of a name tag (`tagPaint`), else it takes `effect`'s. */
	color?: string;
	framed?: boolean;
	/** First-row tile: eager, high-priority image (see ItemImg). */
	priority?: boolean;
	/** The item behind the picture: opens its preview card (see ItemImg). */
	preview: ShownItem | false | null;
}) {
	return (
		<div
			className={cn(
				"flex aspect-square items-center justify-center overflow-hidden rounded-md",
				framed ? "item-frame" : "bg-muted/40",
				className
			)}
			{...(framed ? itemFrame(quality) : {})}
		>
			<ItemImg
				alt={name}
				className="p-2"
				color={color}
				effect={type ? { fn: effect, type } : undefined}
				iconClassName="size-8"
				image={image}
				preview={preview}
				priority={priority}
				quality={quality}
				size={128}
				sizes={sizes}
			/>
		</div>
	);
}

const STATUS_VARIANT: Record<
	OrderStatus,
	"default" | "secondary" | "outline" | "destructive"
> = {
	awaiting_payment: "outline",
	awaiting_trade: "secondary",
	cancelled: "outline",
	delivered: "default",
	failed: "destructive",
	pending: "secondary",
	refunded: "outline",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
	return <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>;
}

// The one default picture (#2021): what every place shows for an item that has
// no picture, or whose picture does not load. Drawn at the picture's own size,
// so nothing moves. It never asks for itself again when it fails too.
import { ITEM_IMAGE_UNKNOWN } from "@hype/contracts/items";
import { cn } from "@hype/ui/lib/utils";

import { itemThumbSrc, THUMB_MAX_CSS } from "@/lib/art-src";

const SMALL = itemThumbSrc(ITEM_IMAGE_UNKNOWN) ?? ITEM_IMAGE_UNKNOWN;

/** An element, not a component: the preview card puts its handlers on it. */
export function noPicture({
	alt,
	className,
	size,
}: {
	/** The item's name; "" where its name stands next to it. */
	alt: string;
	className?: string;
	/** As wide as it is drawn, in CSS pixels. */
	size: number;
}) {
	return (
		// biome-ignore lint/performance/noImgElement: a static picture from public/art, already in the two sizes the site needs
		<img
			alt={alt}
			className={cn("size-full object-contain", className)}
			data-no-picture=""
			decoding="async"
			height={size}
			src={size > THUMB_MAX_CSS ? ITEM_IMAGE_UNKNOWN : SMALL}
			width={size}
		/>
	);
}

import type { CSSProperties } from "react";

import { formatNumber } from "@/lib/format";
import { itemSlots } from "@/lib/item-slots";
import { platform } from "@/lib/platform";

/** A site path as it is on the site; Titan Desktop is not on its address. */
const addressOf = (image: string): string =>
	image.startsWith("/") && !itemSlots()
		? `${platform().origin()}${image}`
		: image;

/**
 * A TF2 item in a feed post (#1369), for the site and Titan Desktop: its
 * picture in its quality colour, named for a screen reader. Pages of the site
 * use Tf2ItemTile. Styled in announce-trades.css.
 */
export function Tf2PostTile({
	count = 1,
	image,
	label,
	size,
	tone,
}: {
	count?: number;
	image: string;
	label: string;
	/** Width and height, about, in CSS pixels. */
	size: number;
	/** The item's quality colour. */
	tone?: string | null;
}) {
	return (
		<span
			className="item-frame ann-trade-tf2"
			style={{ "--q": tone } as CSSProperties}
			title={label}
		>
			{/* biome-ignore lint/performance/noImgElement: static item art; the launcher has no image loader */}
			<img
				alt={label}
				decoding="async"
				height={size}
				loading="lazy"
				referrerPolicy="no-referrer"
				src={addressOf(image)}
				width={size}
			/>
			{count > 1 ? (
				<span aria-hidden="true" className="ann-trade-count">
					x{formatNumber(count)}
				</span>
			) : null}
		</span>
	);
}

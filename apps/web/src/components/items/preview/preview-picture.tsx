// The item's own picture, large: on the item preview card, and in the item
// viewer (#2037) while its 3D model loads or when it cannot be drawn.
import { styledName } from "@hype/contracts/item-styles";
import { DEFAULT_ASSET_BASE, iconUrl } from "@hype/tf-stage";

import { plainText } from "@/components/name-tags/coloured-text";
import { drawnSpec } from "@/components/styles/drawn-spec";

import { ItemImg } from "../item-image";
import type { PreviewItem } from "./preview-data";
import { tagColours } from "./tag-colours";

export function PreviewPicture({
	className,
	item,
	size = 160,
}: {
	/** The look of a broken weapon's picture (`brokenArt`). */
	className?: string;
	item: PreviewItem;
	/** How large it is drawn, in CSS pixels. */
	size?: number;
}) {
	if (item.tf2) {
		return (
			// biome-ignore lint/performance/noImgElement: TF2 icons are static files from /assets (no next/image loader)
			<img
				alt=""
				className="size-full object-contain"
				decoding="async"
				height={size}
				src={iconUrl(DEFAULT_ASSET_BASE, item.tf2.icon)}
				width={size}
			/>
		);
	}
	return (
		<ItemImg
			alt={styledName(plainText(item.name), item.styles, item.customName)}
			className={className}
			color={item.paint ? null : (tagColours(item) ?? item.color)}
			effect={
				item.type
					? {
							fn: drawnSpec(item),
							head: item.head,
							type: item.type,
						}
					: undefined
			}
			image={item.image}
			preview={false}
			quality={item.quality}
			size={size}
		/>
	);
}

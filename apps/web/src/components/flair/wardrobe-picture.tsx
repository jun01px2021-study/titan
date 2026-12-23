import type { WardrobeItem } from "@hype/contracts/wardrobe-catalog";

/** A Wardrobe item's still, whole in its tile. */
export function WardrobePicture({ item }: { item: WardrobeItem }) {
	return (
		// biome-ignore lint/performance/noImgElement: tiny static stills from public/
		<img
			alt=""
			className="size-full object-contain p-1"
			height={68}
			src={item.image}
			width={68}
		/>
	);
}

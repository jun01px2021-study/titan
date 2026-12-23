import type { WardrobeItem } from "@hype/contracts/wardrobe-catalog";

/** A Wardrobe item's still, filling its tile. */
export function WardrobePicture({ item }: { item: WardrobeItem }) {
	return (
		// biome-ignore lint/performance/noImgElement: tiny static stills from public/
		<img
			alt=""
			className="size-full rounded-md object-cover"
			height={68}
			src={item.image}
			width={68}
		/>
	);
}

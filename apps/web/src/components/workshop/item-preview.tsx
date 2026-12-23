import { Credits } from "@/components/core/num";
import { ItemPreviewCard } from "@/components/items/preview/item-preview-card";

import { stripColorCodes } from "./shared";

/**
 * A submitted item or weapon in the site's item preview card (#1621), with
 * its suggested price: for the ones made elsewhere. (Items made in the Item
 * Designer draw their own card and preview: ./designer.)
 */
export function SubmittedItemCard({
	name,
	rarity,
	image,
	description,
	price,
	caption,
}: {
	name: string;
	rarity: string;
	image: string;
	description?: string;
	price?: number;
	caption?: string;
}) {
	return (
		<div className="w-full max-w-72">
			<ItemPreviewCard
				item={{
					description,
					extra:
						price === undefined ? undefined : (
							<p className="tabular-nums">
								<Credits cents={price} />
							</p>
						),
					image,
					itemId: null,
					name: stripColorCodes(name).slice(0, 40) || "Unnamed",
					quality: rarity || null,
					type: caption || null,
				}}
			/>
		</div>
	);
}

import type { PetCopyView } from "@hype/contracts/pets/copy-view";
import { cn } from "@hype/ui/lib/utils";

import { ItemPicture } from "@/components/items/item-picture";
import { PaintTint } from "@/components/items/paint-tint";
import type { SiteItem } from "@/components/items/preview/preview-from";

import { PET_SIZE_BIGGEST } from "./hatch-moment";

/**
 * A pet as it hatched (#1997): its species' picture in its own colour and at
 * its own size. The biggest pet there is fills the box.
 */
export function PetPortrait({
	className,
	item,
	pet,
}: {
	className?: string;
	item: SiteItem;
	pet: Pick<PetCopyView, "colour" | "size">;
}) {
	const picture = (
		<ItemPicture
			className="size-full object-contain"
			item={item}
			preview={false}
			priority
			size={192}
		/>
	);
	return (
		<span className={cn("grid aspect-square place-items-center", className)}>
			<span
				className="block aspect-square"
				style={{ width: `${(100 * pet.size) / PET_SIZE_BIGGEST}%` }}
			>
				{pet.colour ? (
					<PaintTint spec={pet.colour}>{picture}</PaintTint>
				) : (
					picture
				)}
			</span>
		</span>
	);
}

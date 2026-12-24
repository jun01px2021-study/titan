import { plainText } from "@hype/contracts/colour-codes";
import type { PetCopyView } from "@hype/contracts/pets/copy-view";
import { petBrief } from "@hype/contracts/pets/words";
import { cn } from "@hype/ui/lib/utils";

/**
 * One pet in a sentence (#1608), for a row that sells it: a hover card is not
 * enough there, because a phone and a keyboard have none. A span, so it also
 * fits inside the text of a confirmation.
 */
export function PetBrief({
	className,
	pet,
}: {
	className?: string;
	pet: PetCopyView | null | undefined;
}) {
	return pet ? (
		<span
			className={cn(
				"block break-words text-muted-foreground text-xs",
				className
			)}
		>
			{petBrief(pet)}
		</span>
	) : null;
}

interface PetEntry {
	inventoryItemId: string;
	item?: { name: string; pet?: PetCopyView | null } | null;
}

/** The pets among the items of an offer, under their pictures. */
export function PetBriefs({ entries }: { entries: readonly PetEntry[] }) {
	const pets = entries.filter(({ item }) => item?.pet);
	return pets.length > 0 ? (
		<ul aria-label="Pets in this offer" className="space-y-1">
			{pets.map(({ inventoryItemId, item }) =>
				item ? (
					<li className="text-xs" key={inventoryItemId}>
						<span className="font-medium">{plainText(item.name)}</span>
						<PetBrief pet={item.pet} />
					</li>
				) : null
			)}
		</ul>
	) : null;
}

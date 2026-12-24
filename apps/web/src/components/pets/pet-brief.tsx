import type { PetCopyView } from "@hype/contracts/pets/copy-view";
import { petBrief } from "@hype/contracts/pets/words";
import { cn } from "@hype/ui/lib/utils";

/**
 * One pet in a sentence (#1608), for a row that sells it: a hover card is not
 * enough there, because a phone and a keyboard have none.
 */
export function PetBrief({
	className,
	pet,
}: {
	className?: string;
	pet: PetCopyView | null | undefined;
}) {
	return pet ? (
		<p className={cn("break-words text-muted-foreground text-xs", className)}>
			{petBrief(pet)}
		</p>
	) : null;
}

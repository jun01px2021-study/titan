import { isLineId } from "@hype/contracts/balance/lists";
import { cn } from "@hype/ui/lib/utils";
import { CaptionsIcon } from "lucide-react";

import { Tf2ItemTile } from "@/components/items/tf2-item-tile";
import { weaponPicture } from "@/lib/balance/weapon-picture";

/**
 * The TF2 picture of a balance list's weapon, or the mark of a subtitle; its
 * name stands beside it.
 */
export function WeaponTile({
	className,
	id,
}: {
	className?: string;
	/** The weapon's id in its list. */
	id: string;
}) {
	if (isLineId(id)) {
		return (
			<span
				aria-hidden
				className={cn(
					"grid size-11 shrink-0 place-items-center rounded-lg bg-tint text-muted-foreground",
					className
				)}
			>
				<CaptionsIcon className="size-1/2" />
			</span>
		);
	}
	return (
		<Tf2ItemTile
			className={cn("size-11 shrink-0 p-1", className)}
			{...weaponPicture(id)}
		/>
	);
}

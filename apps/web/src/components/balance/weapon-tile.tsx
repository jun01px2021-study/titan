import { cn } from "@hype/ui/lib/utils";

import { Tf2ItemTile } from "@/components/items/tf2-item-tile";
import { weaponPicture } from "@/lib/balance/weapon-picture";

/** The TF2 picture of a balance list's weapon; its name stands beside it. */
export function WeaponTile({
	className,
	id,
}: {
	className?: string;
	/** The weapon's id in its list. */
	id: string;
}) {
	return (
		<Tf2ItemTile
			className={cn("size-11 shrink-0 p-1", className)}
			{...weaponPicture(id)}
		/>
	);
}

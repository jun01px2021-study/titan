"use client";

import { PET_EGG_ITEM_TYPE } from "@hype/contracts/pets";
import dynamic from "next/dynamic";

// Only an egg loads the list of what is inside.
const EggOdds = dynamic(() => import("./egg-odds").then((m) => m.EggOdds));

/** The odds of a Pet Egg where it is sold (#1608); nothing for other items. */
export function EggOddsNote({
	fn,
	type,
}: {
	/** The item's function: which egg it is (#2001). */
	fn: string | null | undefined;
	type: string | null | undefined;
}) {
	return type === PET_EGG_ITEM_TYPE ? (
		<section aria-label="What can hatch" className="space-y-2">
			<h3 className="font-semibold text-sm">What can hatch</h3>
			<EggOdds fn={fn} />
		</section>
	) : null;
}

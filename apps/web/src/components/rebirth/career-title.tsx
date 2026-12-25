import type { CareerTitle } from "@hype/contracts/career-titles";
import { CheckIcon } from "lucide-react";

import { WornTitle } from "@/components/name-tags/worn-title";

/** A career title (#756) as it looks beside a name. */
export function CareerTitleName({ title }: { title: CareerTitle }) {
	return (
		<WornTitle
			className="ms-0"
			title={{
				color: title.color,
				id: title.key,
				key: title.key,
				name: title.name,
			}}
		/>
	);
}

/** The tick on a row the player has reached. */
export function YoursMark() {
	return (
		<span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700 text-xs dark:text-emerald-400">
			<CheckIcon aria-hidden="true" className="size-3" />
			Yours
		</span>
	);
}

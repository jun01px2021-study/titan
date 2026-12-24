import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

import { FamilyMedalArt } from "@/components/badges-3d/family-medal-art";
import { CARD_SET_LEVELS, kitMedal } from "@/components/badges-3d/medal-kit";

const TOP = CARD_SET_LEVELS.length;

/** What the next craft of the set does for its badge. */
function nextStep(level: number): string {
	if (level === 0) {
		return "Craft this set to earn its badge.";
	}
	return level < TOP
		? `Level ${level} of ${TOP}. Craft the set again to reach level ${level + 1}.`
		: `Level ${TOP} of ${TOP}, the highest.`;
}

/**
 * The badge of a trading card series (#207) on its set: the level it has,
 * dimmed before the first craft, and what the next craft does. It opens the
 * badge in 3D on the medals page.
 */
export function CardSetBadge({
	crafted,
	series,
}: {
	/** Sets of the series crafted so far. */
	crafted: number;
	/** The series' number. */
	series: number;
}) {
	const level = Math.min(crafted, TOP);
	const step = `${series}-${Math.max(1, level)}`;
	const medal = kitMedal(`card-set:${step}`);
	if (!medal) {
		return null;
	}
	return (
		<Link
			className="flex w-fit max-w-full items-center gap-4 rounded-xl bg-muted/40 py-3 pr-5 pl-4 outline-none transition-colors hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring"
			href={`/inventory/medals?medal=card-set-${step}` as Route}
		>
			<FamilyMedalArt
				className={cn(level === 0 && "opacity-45 grayscale")}
				medalKey={medal.key}
				size={72}
			/>
			<span className="min-w-0">
				<span className="block font-semibold text-sm">{medal.name}</span>
				<span className="block text-muted-foreground text-sm">
					{nextStep(level)}
				</span>
			</span>
		</Link>
	);
}

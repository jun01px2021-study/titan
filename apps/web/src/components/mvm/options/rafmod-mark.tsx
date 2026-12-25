"use client";

// The mark of everything only Rafmod reads (#919): one icon in a colour no
// other option has, on settings, search results, robots, waves and missions.

import { cn } from "@hype/ui/lib/utils";
import { PuzzleIcon } from "lucide-react";

import { Tip } from "@/components/mvm/options/tip";

export const RAFMOD_TIP =
	"Rafmod only: needs a server with the Rafmod extension.";

export function RafmodMark({
	className,
	label = "Rafmod only",
	tip = RAFMOD_TIP,
}: {
	className?: string;
	/** What a screen reader says for the icon. */
	label?: string;
	/** Another explanation; "" for a mark inside a button with its own tip. */
	tip?: string;
}) {
	return (
		<Tip text={tip}>
			<span
				className={cn(
					"inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300",
					className
				)}
				data-rafmod=""
			>
				<PuzzleIcon aria-hidden className="size-3" />
				<span className="sr-only">{label}</span>
			</span>
		</Tip>
	);
}

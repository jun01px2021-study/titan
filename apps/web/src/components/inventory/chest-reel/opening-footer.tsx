"use client";

import { Checkbox } from "@hype/ui/components/checkbox";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import { SfxToggle } from "@/components/core/micro/sfx-toggle";
import { useSetSiteChoice } from "@/components/site/site-choice-sync";

import { useSkipRoll } from "./skip-roll";

/**
 * Under everything that opens with an animation, chests (#1077) and pet eggs
 * (#1997): one remembered choice to skip it, the sound, and the buttons.
 */
export function OpeningFooter({
	children,
	label,
	settled,
}: {
	children: ReactNode;
	/** "Skip the roll"; " next time" comes after it. */
	label: string;
	/** The animation is over. */
	settled: boolean;
}) {
	const skip = useSkipRoll();
	const setChoice = useSetSiteChoice();
	return (
		// The name pins it to the drawer's foot on a phone (drawer-phone.css).
		<div
			className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 max-md:-mx-4 max-md:bg-popover max-md:px-4 max-md:pt-2"
			data-slot="opening-footer"
		>
			<div className="flex items-center gap-2 text-sm">
				<Checkbox
					checked={skip}
					id="chest-skip-roll"
					onCheckedChange={(checked) =>
						setChoice("skipChestRoll", checked === true)
					}
				/>
				<label className="text-muted-foreground" htmlFor="chest-skip-roll">
					{label}
					<span className={cn(settled && "max-md:sr-only")}> next time</span>
				</label>
				<SfxToggle />
			</div>
			<div className="flex flex-wrap items-center gap-2">{children}</div>
		</div>
	);
}

"use client";

import { cn } from "@hype/ui/lib/utils";

import { CurrencyText } from "@/components/core/currency-amount";

import { artOf, CampaignThumb } from "./campaign-art";
import { LaneMark, lockWords } from "./campaign-list";
import { type Campaign, type Show, segmentsOf } from "./campaign-model";
import { SegmentBar } from "./segment-bar";

/**
 * The compact head of a campaign (titan#1860). It lies over its card and
 * sticks to the top of the screen until the card ends, so the next campaign
 * pushes it out. It takes no room of its own, and takes no clicks. Readers
 * have the full head, so it is hidden from them.
 */
export function CampaignBar({
	campaign,
	lane,
	nowMs,
	shown,
}: {
	campaign: Campaign;
	lane: Show;
	nowMs: number;
	/** The full head has scrolled away. */
	shown: boolean;
}) {
	const { category, done, locked, set, steps } = campaign;
	const total = steps.length;
	return (
		<div
			aria-hidden="true"
			className="pointer-events-none absolute inset-0 z-10"
		>
			<div
				className={cn(
					"sticky top-0 rounded-b-2xl bg-card pt-[env(safe-area-inset-top)] shadow-md transition-opacity duration-150 motion-reduce:transition-none",
					!shown && "invisible opacity-0"
				)}
				data-campaign-bar={shown ? "shown" : "hidden"}
			>
				<div className="flex h-14 items-center gap-3 px-4 lg:px-6">
					<CampaignThumb
						className="size-9"
						locked={locked}
						src={artOf(category, set)}
					/>
					<div className="min-w-0 flex-1 space-y-1.5">
						<div className="flex items-baseline gap-3">
							<p className="min-w-0 flex-1 truncate font-display font-semibold text-sm leading-5">
								{set.name}
							</p>
							<LaneMark lane={lane} />
							{total > 0 ? (
								<p className="shrink-0 text-muted-foreground text-xs tabular-nums">
									{done} of {total}
									<span className="hidden sm:inline">
										{total === 1 ? " step" : " steps"}
									</span>
								</p>
							) : null}
						</div>
						{locked ? (
							<p className="truncate text-muted-foreground text-xs">
								<CurrencyText>{lockWords(set, nowMs)}</CurrencyText>
							</p>
						) : (
							<SegmentBar label="" segments={segmentsOf(campaign)} thin />
						)}
					</div>
				</div>
			</div>
		</div>
	);
}

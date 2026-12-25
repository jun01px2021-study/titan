"use client";

import { memo, type RefObject, useEffect, useRef, useState } from "react";

import { CampaignBar } from "./campaign-bar";
import { BAR_PX, reservedHeight } from "./campaign-follow";
import { CampaignHeader } from "./campaign-header";
import type { BoardCampaign } from "./campaign-leaderboard";
import type { Campaign, Show } from "./campaign-model";
import { CampaignSteps } from "./campaign-steps";

/** The element has scrolled away over the top, under the bar's place. */
function useScrolledPast(ref: RefObject<HTMLElement | null>): boolean {
	const [past, setPast] = useState(false);
	useEffect(() => {
		const element = ref.current;
		if (!element || typeof IntersectionObserver === "undefined") {
			return;
		}
		// All that is lower counts as on screen, so a jump past it is seen too.
		// A busy page hands over several changes at once: the last one is now.
		const seen = new IntersectionObserver(
			(entries) => setPast(entries.at(-1)?.isIntersecting === false),
			{ rootMargin: `-${BAR_PX}px 0px 1000000px 0px` }
		);
		seen.observe(element);
		return () => seen.disconnect();
	}, [ref]);
	return past;
}

/** A campaign's head, its steps, and the bar that stays while they scroll. */
function CampaignBody({
	campaign,
	lane,
	nowMs,
	onLeaderboard,
}: {
	campaign: Campaign;
	lane: Show;
	nowMs: number;
	onLeaderboard: (campaign: BoardCampaign) => void;
}) {
	const head = useRef<HTMLDivElement>(null);
	const past = useScrolledPast(head);
	return (
		<>
			<CampaignBar campaign={campaign} lane={lane} nowMs={nowMs} shown={past} />
			<div className="space-y-6">
				<div ref={head}>
					<CampaignHeader
						campaign={campaign}
						nowMs={nowMs}
						onLeaderboard={() => onLeaderboard(campaign.set)}
					/>
				</div>
				<CampaignSteps campaign={campaign} nowMs={nowMs} />
			</div>
		</>
	);
}

/**
 * One campaign of the scroll (titan#1860). Until it comes near the screen it
 * is its name in a card of about the right height. The scroll margins keep
 * the campaign and its buttons clear of the notch and of the bar.
 */
function Slot({
	campaign,
	drawn,
	...body
}: {
	campaign: Campaign;
	drawn: boolean;
	lane: Show;
	nowMs: number;
	onLeaderboard: (campaign: BoardCampaign) => void;
}) {
	const { id, name } = campaign.set;
	return (
		<section
			aria-label={name}
			className="relative scroll-mt-[calc(1rem+env(safe-area-inset-top))] rounded-2xl bg-card p-4 lg:p-6 [&_button]:scroll-mt-[calc(env(safe-area-inset-top)+0.25rem)]"
			data-blank={drawn ? undefined : ""}
			data-campaign={id}
			style={drawn ? undefined : { minHeight: reservedHeight(campaign) }}
		>
			{drawn ? (
				<CampaignBody campaign={campaign} {...body} />
			) : (
				<h2 className="font-display font-semibold text-[22px] leading-tight">
					{name}
				</h2>
			)}
		</section>
	);
}

/** Drawn again only for its own changes: a scroll goes past many of them. */
export const CampaignSlot = memo(Slot);

"use client";

import type { Route } from "next";
import { type ReactNode, useRef } from "react";

import { ListSearch } from "@/components/site/list-search";
import { NoMatches } from "@/components/site/list-search-states";

import type { BoardCampaign } from "./campaign-leaderboard";
import { CampaignList, CampaignStrip } from "./campaign-list";
import {
	type Campaign,
	type CampaignGroup,
	laneOf,
	type ShowChoice,
} from "./campaign-model";
import { CampaignSlot } from "./campaign-slot";
import { type Asked, useCampaignScroll } from "./use-campaign-scroll";

const EMPTY: Record<ShowChoice, string> = {
	all: "There are no campaigns to show right now.",
	completed: "You have not finished a campaign yet.",
	expired: "None of the campaigns you played have ended.",
	live: "No campaigns are in progress right now.",
};

/**
 * The Campaign tab's two columns: the campaign list on the left (300 px and
 * sticky; a snap strip on phones) and on the right every listed campaign, one
 * under the other in the same order (titan#1860): its head, every step with
 * its reward, and the bonus (titan#1329). The list marks the one in view.
 */
export function CampaignView({
	asked,
	campaigns,
	groups,
	filtered,
	flat,
	newIds,
	show,
	query,
	words,
	nowMs,
	onLeaderboard,
	faq,
}: {
	/** The campaign that the address names. */
	asked: Asked;
	/** The campaigns of `groups`, in order. */
	campaigns: readonly Campaign[];
	groups: readonly CampaignGroup[];
	/** A search or a filter is on, so an empty list is their doing. */
	filtered: boolean;
	/** One list in the player's order instead of groups. */
	flat: boolean;
	/** Campaigns that came since the player's last visit (#1559). */
	newIds: ReadonlySet<string>;
	show: ShowChoice;
	query: string;
	words: readonly string[];
	nowMs: number;
	/** Opens the leaderboard of a whole campaign. */
	onLeaderboard: (campaign: BoardCampaign) => void;
	/** The questions, under both columns. */
	faq: ReactNode;
}) {
	const { drawn, pick, stack, viewed } = useCampaignScroll(campaigns, asked);
	const questions = useRef<HTMLHeadingElement>(null);
	const list = {
		flat,
		groups,
		newIds,
		nowMs,
		onSelect: pick,
		selected: viewed,
		show,
		words,
	};
	/** Past every campaign at once, with no step in the history. */
	const toQuestions = () => {
		questions.current?.scrollIntoView({ behavior: "instant" });
		questions.current?.focus({ preventScroll: true });
	};
	const empty = campaigns.length === 0;
	return (
		<div className="space-y-8">
			<div className="space-y-4 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
				<aside className="space-y-4 lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100dvh-2rem)] lg:flex-col">
					<ListSearch
						label="Search campaigns"
						placeholder="Search steps, maps or rewards"
					/>
					<div
						className="hidden min-h-0 overflow-y-auto lg:block lg:pr-1"
						data-campaign-list
					>
						<CampaignList {...list} />
					</div>
					<div className="lg:hidden">
						<CampaignStrip {...list} />
					</div>
					<button
						className="shrink-0 self-start text-muted-foreground text-sm underline-offset-4 hover:text-foreground hover:underline lg:px-2"
						onClick={toQuestions}
						type="button"
					>
						Questions about campaigns
					</button>
				</aside>
				<div className="min-w-0">
					<div className="space-y-4 lg:space-y-6" ref={stack}>
						{campaigns.map((campaign) => (
							<CampaignSlot
								campaign={campaign}
								drawn={drawn.has(campaign.set.id)}
								key={campaign.set.id}
								lane={laneOf(campaign.set, show)}
								nowMs={nowMs}
								onLeaderboard={onLeaderboard}
							/>
						))}
					</div>
					{empty ? (
						<div className="rounded-2xl bg-card p-4 lg:p-6">
							{filtered ? (
								<NoMatches
									clearHref={"/contracts/campaign" as Route}
									query={query}
									what="campaigns"
								/>
							) : (
								<p className="py-10 text-center text-muted-foreground text-sm">
									{EMPTY[show]}
								</p>
							)}
						</div>
					) : null}
				</div>
			</div>
			<section aria-labelledby="campaign-faq" className="space-y-3">
				<h2
					className="scroll-mt-4 font-display font-semibold text-lg outline-none"
					id="campaign-faq"
					ref={questions}
					tabIndex={-1}
				>
					Questions
				</h2>
				{faq}
			</section>
		</div>
	);
}

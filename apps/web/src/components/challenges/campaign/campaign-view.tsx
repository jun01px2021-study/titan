"use client";

import type { Route } from "next";
import type { ReactNode } from "react";

import { ListSearch } from "@/components/site/list-search";
import { NoMatches } from "@/components/site/list-search-states";

import { CampaignHeader } from "./campaign-header";
import { CampaignList, CampaignStrip } from "./campaign-list";
import type { Campaign, CampaignGroup, ShowChoice } from "./campaign-model";
import { CampaignSteps } from "./campaign-steps";

const EMPTY: Record<ShowChoice, string> = {
	all: "There are no campaigns to show right now.",
	completed: "You have not finished a campaign yet.",
	expired: "None of the campaigns you played have ended.",
	live: "No campaigns are live right now.",
};

/**
 * The Campaign tab's two columns: the campaign list on the left (300 px and
 * sticky; a snap strip on phones) and the open campaign on the right, its
 * head, every step with its reward, and the bonus (titan#1329).
 */
export function CampaignView({
	groups,
	campaign,
	filtered,
	flat,
	newIds,
	show,
	query,
	words,
	nowMs,
	onSelect,
	onLeaderboard,
	faq,
}: {
	groups: readonly CampaignGroup[];
	campaign: Campaign | null;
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
	onSelect: (id: string) => void;
	/** Opens the leaderboard of a whole campaign. */
	onLeaderboard: (id: string) => void;
	/** The questions, under both columns. */
	faq: ReactNode;
}) {
	const selected = campaign?.set.id ?? null;
	const list = {
		flat,
		groups,
		newIds,
		nowMs,
		onSelect,
		selected,
		show,
		words,
	};
	return (
		<div className="space-y-8">
			<div className="space-y-4 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
				<aside className="space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1">
					<ListSearch
						label="Search campaigns"
						placeholder="Search steps, maps or rewards"
					/>
					<div className="hidden lg:block">
						<CampaignList {...list} />
					</div>
					<div className="lg:hidden">
						<CampaignStrip {...list} />
					</div>
					<a
						className="hidden px-2 text-muted-foreground text-sm underline-offset-4 hover:text-foreground hover:underline lg:inline-block"
						href="#campaign-faq"
					>
						Questions about campaigns
					</a>
				</aside>
				<section
					aria-label={campaign?.set.name ?? "Campaign"}
					className="space-y-6 rounded-2xl bg-card p-4 lg:p-6"
				>
					{campaign ? (
						<>
							<CampaignHeader
								campaign={campaign}
								nowMs={nowMs}
								onLeaderboard={() => onLeaderboard(campaign.set.id)}
							/>
							<CampaignSteps
								campaign={campaign}
								key={campaign.set.id}
								nowMs={nowMs}
							/>
						</>
					) : null}
					{!campaign && filtered ? (
						<NoMatches
							clearHref={"/contracts/campaign" as Route}
							query={query}
							what="campaigns"
						/>
					) : null}
					{campaign || filtered ? null : (
						<p className="py-10 text-center text-muted-foreground text-sm">
							{EMPTY[show]}
						</p>
					)}
				</section>
			</div>
			<section aria-labelledby="campaign-faq" className="space-y-3">
				<h2
					className="scroll-mt-24 font-display font-semibold text-lg"
					id="campaign-faq"
				>
					Questions
				</h2>
				{faq}
			</section>
		</div>
	);
}

"use client";

// The Insights page (#924): the player's posts on the left, the overview or
// the open post on the right. A phone has one column, with the posts in a
// bottom drawer.
import { plainPlayerName } from "@hype/contracts/colour-codes";
import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { ArrowLeftIcon, ListIcon } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "@/components/site/page-header";

import { PrivateNote } from "../post-insights-card";
import { InsightsOverview } from "./overview";
import { InsightPostList } from "./post-list";
import { InsightPostView } from "./post-view";
import { openInsights, useInsightsState, useProfileInsights } from "./queries";

export function InsightsView() {
	const phone = useIsMobile();
	const [listOpen, setListOpen] = useState(false);
	const state = useInsightsState();
	const name = plainPlayerName(
		useProfileInsights(state.range, state.player).data?.player.name
	);
	return (
		<>
			<PageHeader
				description={
					<PrivateNote own={!state.player}>
						{state.player
							? `Staff view of ${name || "a player"}. Players only see their own numbers.`
							: null}
					</PrivateNote>
				}
				title="Insights"
			/>
			<div className="grid grid-cols-1 gap-6 md:grid-cols-[17rem_minmax(0,1fr)]">
				<aside className="hidden min-w-0 md:block">
					{phone ? null : <InsightPostList state={state} />}
				</aside>
				<div className="@container min-w-0 space-y-4">
					<div className="flex gap-2 md:hidden">
						{state.post ? (
							<Button onClick={() => openInsights(null)} variant="outline">
								<ArrowLeftIcon />
								Overview
							</Button>
						) : null}
						<Button
							aria-haspopup="dialog"
							className="flex-1"
							onClick={() => setListOpen(true)}
							variant="outline"
						>
							<ListIcon />
							Posts and replies
						</Button>
					</div>
					{state.post ? (
						<InsightPostView id={state.post} player={state.player} />
					) : (
						<InsightsOverview state={state} />
					)}
				</div>
			</div>
			{phone ? (
				<BottomSheet
					onOpenChange={setListOpen}
					open={listOpen}
					title="Posts and replies"
				>
					<SheetBody className="px-3 pt-1 pb-4">
						<InsightPostList
							onPicked={() => setListOpen(false)}
							state={state}
						/>
					</SheetBody>
				</BottomSheet>
			) : null}
		</>
	);
}

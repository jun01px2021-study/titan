"use client";

import { SheetHeader, SheetTitle } from "@hype/ui/components/sheet";

import { StepSheet } from "@/components/steps/step-sheet";

import { FinishersList } from "./finishers-list";

/** The campaign whose board is open. */
export interface BoardCampaign {
	id: string;
	name: string;
}

/** Who completed a whole campaign, in the sheet its steps open in (#2020). */
export function CampaignLeaderboard({
	campaign,
	onClose,
	open,
}: {
	/** Kept while the sheet slides away. */
	campaign: BoardCampaign;
	onClose: () => void;
	open: boolean;
}) {
	return (
		<StepSheet accent="var(--brand)" onClose={onClose} open={open}>
			<SheetHeader className="pr-12">
				<p className="text-muted-foreground text-xs">{campaign.name}</p>
				<SheetTitle>Leaderboard</SheetTitle>
			</SheetHeader>
			<div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
				<FinishersList id={campaign.id} key={campaign.id} type="set" />
			</div>
		</StepSheet>
	);
}

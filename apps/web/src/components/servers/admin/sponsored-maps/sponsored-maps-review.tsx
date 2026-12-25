"use client";

import {
	isOpenSponsoredMap,
	type SponsoredMapReview,
} from "@hype/contracts/sponsored-map-uploads";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@hype/ui/components/collapsible";
import { useQuery } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { ReviewCard } from "./review-card";
import { sponsoredReviewsQuery } from "./review-queries";

function Reviews({
	canEdit,
	items,
}: {
	canEdit: boolean;
	items: readonly SponsoredMapReview[];
}) {
	const open = items.filter(({ state }) => isOpenSponsoredMap(state));
	const decided = items.filter(({ state }) => !isOpenSponsoredMap(state));
	return (
		<>
			{open.length > 0 ? (
				<ul aria-label="Maps to decide on" className="space-y-2">
					{open.map((item) => (
						<ReviewCard canEdit={canEdit} item={item} key={item.id} />
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">No map is waiting.</p>
			)}
			{decided.length > 0 ? (
				<Collapsible>
					<CollapsibleTrigger className="group/decided flex min-h-11 items-center gap-2 rounded-lg px-2 font-medium text-sm outline-none hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring">
						Last decided
						<ChevronDownIcon
							aria-hidden
							className="size-4 text-muted-foreground transition-transform group-data-panel-open/decided:rotate-180"
						/>
					</CollapsibleTrigger>
					<CollapsibleContent>
						<ul aria-label="Last decided maps" className="space-y-2 pt-2">
							{decided.map((item) => (
								<ReviewCard canEdit={false} item={item} key={item.id} />
							))}
						</ul>
					</CollapsibleContent>
				</Collapsible>
			) : null}
		</>
	);
}

/** Maps the owners of sponsored servers uploaded: approve or refuse them. */
export function SponsoredMapsReview({ canEdit }: { canEdit: boolean }) {
	const list = useQuery(sponsoredReviewsQuery);
	const { data, error } = list;
	return (
		<Panel aria-label="Maps from sponsors" className="space-y-4">
			<PanelTitle
				hint="Uploaded for a sponsored server. Nothing goes to a server before an admin approves it."
				title="Maps from sponsors"
			/>
			{data ? <Reviews canEdit={canEdit} items={data.items} /> : null}
			{!data && error ? (
				<LoadError
					error={error}
					onRetry={() => list.refetch()}
					title="Could not load the maps of sponsors"
				/>
			) : null}
			{data || error ? null : (
				<SkeletonRows className="h-24 rounded-lg" count={1} />
			)}
		</Panel>
	);
}

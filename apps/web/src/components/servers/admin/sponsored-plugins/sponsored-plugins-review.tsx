"use client";

import {
	SPONSORED_PLUGIN_SOURCE_NOTE,
	type SponsoredPluginReview,
} from "@hype/contracts/sponsored-plugin-uploads";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@hype/ui/components/collapsible";
import { useQuery } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { PluginReviewCard } from "./review-card";
import { pluginReviewsQuery } from "./review-queries";

function Reviews({
	canEdit,
	items,
}: {
	canEdit: boolean;
	items: readonly SponsoredPluginReview[];
}) {
	const waiting = items.filter(({ state }) => state === "waiting");
	const decided = items.filter(({ state }) => state !== "waiting");
	return (
		<>
			{waiting.length > 0 ? (
				<>
					<p className="text-sm">
						Read the source before you approve. {SPONSORED_PLUGIN_SOURCE_NOTE}
					</p>
					<ul aria-label="Plugins to decide on" className="space-y-2">
						{waiting.map((item) => (
							<PluginReviewCard canEdit={canEdit} item={item} key={item.id} />
						))}
					</ul>
				</>
			) : (
				<p className="text-muted-foreground text-sm">No plugin is waiting.</p>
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
						<ul aria-label="Last decided plugins" className="space-y-2 pt-2">
							{decided.map((item) => (
								<PluginReviewCard canEdit={canEdit} item={item} key={item.id} />
							))}
						</ul>
					</CollapsibleContent>
				</Collapsible>
			) : null}
		</>
	);
}

/** Plugins the owners of sponsored servers uploaded: approve or refuse them. */
export function SponsoredPluginsReview({ canEdit }: { canEdit: boolean }) {
	const list = useQuery(pluginReviewsQuery);
	const { data, error } = list;
	return (
		<Panel aria-label="Plugins from sponsors" className="space-y-4">
			<PanelTitle
				hint="Uploaded for one sponsored server. Nothing goes to it before an admin approves."
				title="Plugins from sponsors"
			/>
			{data ? <Reviews canEdit={canEdit} items={data.items} /> : null}
			{!data && error ? (
				<LoadError
					error={error}
					onRetry={() => list.refetch()}
					title="Could not load the plugins of sponsors"
				/>
			) : null}
			{data || error ? null : (
				<SkeletonRows className="h-24 rounded-lg" count={1} />
			)}
		</Panel>
	);
}

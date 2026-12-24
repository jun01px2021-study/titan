"use client";

import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ImageIcon, ImageOffIcon } from "lucide-react";

import { useStaffQueues } from "@/components/admin/admin-sidebar";
import { FilterBar, FilterChips } from "@/components/admin/kit/controls";
import { EmptyState } from "@/components/admin/kit/surface";
import { useUrlFilters } from "@/components/admin/kit/use-url-filters";
import { submissionsStatusQuery } from "@/components/gallery/submit/submissions";
import { QueryState, SkeletonList } from "@/components/site/query-state";

import { BannedPlayers, DecidedList } from "./decided-list";
import { type ScreenshotTab, useScreenshots } from "./queries";
import { ReviewDesk } from "./review-desk";

type View = ScreenshotTab | "banned";
const DEFAULTS = { show: "pending" };
const TABS: { label: string; value: View }[] = [
	{ label: "Pending", value: "pending" },
	{ label: "Accepted", value: "accepted" },
	{ label: "Not accepted", value: "rejected" },
	{ label: "Banned players", value: "banned" },
];
const EMPTY: Record<ScreenshotTab, { hint: string; title: string }> = {
	accepted: {
		hint: "Screenshots you accept go on the We Are Titan wall or in their map's gallery. They are listed here too.",
		title: "Nothing accepted yet",
	},
	pending: {
		hint: "New screenshots from players show up here, the oldest first.",
		title: "No screenshots to review",
	},
	rejected: {
		hint: "Screenshots you turn down are listed here with the reason. Their files are deleted.",
		title: "Nothing turned down yet",
	},
};

function Shots({ tab }: { tab: ScreenshotTab }) {
	const query = useScreenshots(tab);
	const shots = query.data?.pages.flatMap((page) => page.items) ?? [];
	return (
		<QueryState
			empty={<EmptyState {...EMPTY[tab]} icon={ImageIcon} />}
			error={query.error}
			isEmpty={shots.length === 0}
			loading={query.isPending}
			onRetry={query.refetch}
			skeleton={
				<SkeletonList
					className={tab === "pending" ? "h-96" : "h-32"}
					count={tab === "pending" ? 1 : 3}
				/>
			}
		>
			{tab === "pending" ? (
				<ReviewDesk
					hasMore={query.hasNextPage}
					loadingMore={query.isFetchingNextPage}
					onMore={() => query.fetchNextPage()}
					shots={shots}
				/>
			) : (
				<div className="space-y-3">
					<DecidedList shots={shots} />
					{query.hasNextPage ? (
						<Button
							disabled={query.isFetchingNextPage}
							onClick={() => query.fetchNextPage()}
							type="button"
							variant="secondary"
						>
							{query.isFetchingNextPage ? "Loading…" : "Load more"}
						</Button>
					) : null}
				</div>
			)}
		</QueryState>
	);
}

/** /admin/gallery: what players sent in, what was decided, who may not send. */
export function ScreenshotQueue() {
	const [{ show }, setFilters] = useUrlFilters(DEFAULTS);
	const view = TABS.find((tab) => tab.value === show)?.value ?? "pending";
	const { data: queues } = useStaffQueues();
	const { data: status } = useQuery(submissionsStatusQuery);
	const waiting = queues?.gallerySubmissions ?? undefined;
	if (status && !status.open) {
		return (
			<EmptyState
				hint="This server has no storage for them yet, so the We Are Titan page sends players to Discord. The queue opens here once storage is set up."
				icon={ImageOffIcon}
				title="Players can't send screenshots yet"
			/>
		);
	}
	return (
		<div className="space-y-4">
			<FilterBar>
				<FilterChips
					label="Screenshots"
					onChange={(next) => setFilters({ show: next })}
					options={TABS.map((tab) =>
						tab.value === "pending" ? { ...tab, count: waiting } : tab
					)}
					value={view}
				/>
			</FilterBar>
			{view === "banned" ? <BannedPlayers /> : <Shots key={view} tab={view} />}
		</div>
	);
}

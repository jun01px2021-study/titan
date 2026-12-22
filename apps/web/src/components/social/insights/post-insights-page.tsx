"use client";

import { htmlToPlainText } from "@hype/contracts/html-text";
// All insights of one post (#790): the four numbers against the typical post
// and views over time, for its author and staff (#1528), and the activity
// (who liked it), for its author only.
import type {
	InsightAudience,
	InsightRange,
} from "@hype/contracts/social-insights";
import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useState } from "react";
import { Num } from "@/components/core/num";
import { TimeAgo } from "@/components/social/time-ago";
import type { FeedPost } from "@/components/social/types";
import { usePostInsights } from "./insights-queries";
import { PostActivitySheet } from "./post-activity";
import {
	InsightFilters,
	InsightNumbers,
	PrivateNote,
	postLabels,
} from "./post-insights-card";
import { ageLabel, ViewsChart } from "./views-chart";

export function PostInsightsPage({
	own,
	post,
}: {
	/** The viewer wrote the post (else: staff). */
	own: boolean;
	post: FeedPost;
}) {
	const [audience, setAudience] = useState<InsightAudience>("all");
	const [range, setRange] = useState<InsightRange>("since");
	const [activityOpen, setActivityOpen] = useState(false);
	const insights = usePostInsights(post.id, audience, range);
	const { data } = insights;
	const text = htmlToPlainText(post.html);
	return (
		<div className="space-y-6">
			<header className="space-y-1.5">
				<h1 className="font-bold text-2xl">Post insights</h1>
				<p className="line-clamp-2 text-muted-foreground text-sm">
					{text || "Photo post"} · <TimeAgo date={post.createdAt} />
				</p>
				<PrivateNote own={own} />
			</header>
			<InsightFilters
				audience={audience}
				onAudience={setAudience}
				onRange={setRange}
				range={range}
			/>
			{data ? (
				<InsightNumbers data={data} own={own} tiles />
			) : (
				<Skeleton aria-label="Loading insights" className="h-24 w-full" />
			)}
			{insights.isError && !data ? (
				<p className="text-muted-foreground text-sm">Couldn't load insights.</p>
			) : null}
			<section className="space-y-3 rounded-2xl bg-tint p-4">
				<h2 className="font-semibold">Views over time</h2>
				{data ? (
					<>
						<ViewsChart labels={postLabels(own)} series={data.series} />
						<p className="text-muted-foreground text-xs">
							Each point is views so far,{" "}
							{data.bucketHours === 1
								? "hour by hour"
								: `every ${ageLabel(data.bucketHours)}`}
							.{" "}
							{data.typicalOf > 0
								? `${postLabels(own).typical} is the middle of ${own ? "your" : "their"} last ${data.typicalOf} posts at the same age.`
								: null}
						</p>
					</>
				) : null}
			</section>
			{own ? (
				<>
					<section className="flex items-center justify-between gap-3 rounded-2xl bg-tint p-4">
						<div>
							<h2 className="font-semibold">Activity</h2>
							<p className="text-muted-foreground text-sm">
								<Num value={post.likeCount} />{" "}
								{post.likeCount === 1 ? "like" : "likes"}
							</p>
						</div>
						<Button onClick={() => setActivityOpen(true)} variant="outline">
							View activity
						</Button>
					</section>
					<PostActivitySheet
						onOpenChange={setActivityOpen}
						open={activityOpen}
						post={post}
					/>
				</>
			) : null}
		</div>
	);
}

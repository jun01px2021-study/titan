"use client";

// How far an accepted item is on its way to players (#679), for moderators:
// each step of the `workshop-publish` job, what it waits for or what went
// wrong, and Retry. Nothing is shown for an item that was never published.
import {
	WORKSHOP_PUBLISH_STATE_LABEL,
	WORKSHOP_PUBLISH_STEP_LABEL,
	type WorkshopPublishState,
	type WorkshopPublishView,
} from "@hype/contracts/workshop-publish";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RelativeTime } from "@/components/site/relative-time";
import { SIDE_TITLE } from "@/components/site/section-title";
import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";
import { errorMessage } from "./client";

const RUNNING_MS = 5000;
/** A step waits or failed: the job tries again by itself, but not soon. */
const STUCK_MS = 60_000;

const STATE_CLASS: Record<WorkshopPublishState, string> = {
	done: "text-foreground",
	failed: "text-destructive",
	pending: "text-muted-foreground",
	skipped: "text-muted-foreground",
	waiting: "text-foreground",
};

export function PublishPanel({
	result,
	submissionId,
}: {
	/** Its review result: read again once it is accepted or closed. */
	result: string;
	submissionId: string;
}) {
	const client = useQueryClient();
	const path = `/api/workshop/submissions/${submissionId}/publish`;
	const key = ["workshop", "publish", submissionId, result];
	const { data: view } = useQuery({
		queryFn: () => api.get<WorkshopPublishView>(path),
		queryKey: key,
		refetchInterval: livePoll<WorkshopPublishView>((now) => {
			if (!now?.running) {
				return false;
			}
			return now.canRetry ? STUCK_MS : RUNNING_MS;
		}),
	});
	const retry = useMutation({
		mutationFn: () => api.post<WorkshopPublishView>(`${path}/retry`),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: (data) => client.setQueryData(key, data),
	});
	if (!view?.exists) {
		return null;
	}
	return (
		<section className="space-y-3">
			<div className="flex items-center justify-between gap-3">
				<h2 className={SIDE_TITLE}>
					{view.removing ? "Taking it out" : "Publishing"}
				</h2>
				{view.canRetry ? (
					<Button
						disabled={retry.isPending}
						onClick={() => retry.mutate()}
						size="sm"
						type="button"
						variant="outline"
					>
						Retry
					</Button>
				) : null}
			</div>
			<ol className="space-y-3 rounded-2xl bg-card p-4">
				{view.steps.map((step) => (
					<li className="space-y-1" key={step.id}>
						<div className="flex flex-wrap items-baseline justify-between gap-x-3">
							<p className="font-medium text-sm">
								{WORKSHOP_PUBLISH_STEP_LABEL[step.id]}
							</p>
							<p className={cn("text-xs", STATE_CLASS[step.state])}>
								{WORKSHOP_PUBLISH_STATE_LABEL[step.state]}
								{step.at ? (
									<>
										{", "}
										<RelativeTime date={step.at} />
									</>
								) : null}
							</p>
						</div>
						{step.message ? (
							<p className="wrap-anywhere text-muted-foreground text-xs">
								{step.message}
							</p>
						) : null}
					</li>
				))}
			</ol>
		</section>
	);
}

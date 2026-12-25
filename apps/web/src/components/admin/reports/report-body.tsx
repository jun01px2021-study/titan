"use client";

// All of one open report on its card (#2002): what was reported with Remove or
// Restore, the reported player with Ban (#2066), the report and its replies,
// and the reward for the reporter. The parts are those of its own page.
import type { ReportRow } from "@hype/contracts/admin-reports";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQueryClient } from "@tanstack/react-query";

import { STAFF_QUEUES_KEY } from "@/components/admin/admin-sidebar";
import { QueryError } from "@/components/site/query-state";
import { CardConversation } from "@/components/support/card-conversation";
import { ReportReviewPanel } from "@/components/support/report-review";
import { ReportedCommentPanel } from "@/components/support/reported-comment";

import { REPORTS_KEY } from "./report-text";
import { ReportedContentPanel } from "./reported-content";
import { ReportedPlayerPanel } from "./reported-player";
import { useReport } from "./use-reports";

export function ReportBody({
	row,
	viewerId,
}: {
	row: ReportRow;
	viewerId: string;
}) {
	const client = useQueryClient();
	const report = useReport(row.number);
	const changed = () => {
		client.invalidateQueries({ queryKey: REPORTS_KEY });
		client.invalidateQueries({ queryKey: STAFF_QUEUES_KEY });
	};
	if (report.isLoadingError) {
		return (
			<QueryError
				error={report.error}
				onRetry={() => report.refetch()}
				title="Couldn't load the report"
			/>
		);
	}
	const { data } = report;
	if (!data) {
		return <Skeleton className="h-80 rounded-xl" />;
	}
	const { about, content, number, reporter, status } = data;
	return (
		// On the card's own fill, the fills of the page's parts take the next one.
		<div className="grid min-w-0 gap-5 [&>section]:mb-0 [&_.bg-card]:bg-tint">
			{content ? (
				<ReportedContentPanel content={content} viewerId={viewerId} />
			) : null}
			<ReportedPlayerPanel onChanged={changed} report={data} />
			<CardConversation
				label="Report"
				name="report"
				number={number}
				onChanged={changed}
			/>
			{content?.item?.state === "visible" ? (
				<ReportedCommentPanel
					number={number}
					onChanged={changed}
					refType={about?.type}
					status={status}
				/>
			) : null}
			<ReportReviewPanel number={number} owner={reporter.name} />
		</div>
	);
}
